"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, or } from "@prisma/orm-postgres/orm-client";
import { db, type Orm } from "@/lib/db";
import { can, requireViewer, type Viewer } from "@/lib/auth";
import { readFieldValues, type FieldDef } from "@/lib/fields";
import { canSeeRequest } from "@/lib/requests";
import { actionableStep, advance, logEvent, requestCode } from "@/lib/workflow";
import { MAX_FILES, readUploads, storeFiles } from "@/lib/files";
import { sendMail } from "@/lib/mail";
import type { FormState } from "@/components/app/form";

const str = (d: FormData, k: string) => String(d.get(k) ?? "").trim();
const actorOf = (v: Viewer) => ({ id: v.user.id, actedAsId: v.acting?.id ?? null });

function readBody(defs: FieldDef[], needsDates: boolean, data: FormData) {
  const title = str(data, "title");
  const details = str(data, "details");
  if (!title) return { error: "Give the request a title." } as const;
  if (title.length > 200 || details.length > 10000) return { error: "That's too long." } as const;
  const fromDate = str(data, "fromDate") || null;
  const toDate = str(data, "toDate") || null;
  if (needsDates) {
    if (!fromDate || !toDate) return { error: "Enter the from and to dates." } as const;
    if (toDate < fromDate) return { error: "The to date is before the from date." } as const;
  }
  const f = readFieldValues(defs, data);
  if ("error" in f) return { error: f.error! } as const;
  return { body: { title, details, fromDate: needsDates ? fromDate : null, toDate: needsDates ? toDate : null, fields: f.values as never } } as const;
}

export async function fileRequestAction(categoryId: string, _: FormState, data: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  const upload = await readUploads(data);
  if ("error" in upload) return { error: upload.error };
  const result = await db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const me = await orm.User.where({ id: viewer.user.id }).include("orgUnit").first();
    // acting for a club or student body: file from that unit, so its coordinators are the ones above it
    const actingUnit = viewer.acting?.unitId ? await orm.OrgUnit.where({ id: viewer.acting.unitId }).first() : null;
    const from = actingUnit && (actingUnit.kind === "CLUB" || actingUnit.kind === "STUDENT_BODY") ? actingUnit : me?.orgUnit;
    if (!me || !from) return { error: "Your account isn't placed in a unit yet, so there's no one to route to. Ask an administrator." };
    if (!can(viewer, "requests.request.create", from.path)) return { error: "You can't file requests." };
    const cat = await orm.RequestCategory.where({ id: categoryId }).include("steps", (s) => s.orderBy((x) => x.position.asc())).first();
    if (!cat || !cat.isActive) return { error: "That request type is closed." };
    if (await orm.RequestCategory.where({ parentId: categoryId }).first()) return { error: "Choose a more specific type." };
    const read = readBody((cat.fields ?? []) as FieldDef[], cat.needsDates, data);
    if ("error" in read) return { error: read.error };
    const isLog = cat.kind === "LOG";
    const request = await orm.Request.create({ categoryId, applicantId: me.id, unitPath: from.path, status: isLog ? "LOGGED" : "PENDING", ...read.body });
    if (cat.steps.length)
      await orm.RequestStep.createAll(cat.steps.map((s) => ({ requestId: request.id, position: s.position, roleId: s.roleId, participation: isLog ? ("NOTIFY" as const) : s.participation })));
    await storeFiles(orm, upload.files, { requestId: request.id, ownerId: me.id, uploadedById: me.id });
    await logEvent(orm, request.id, actorOf(viewer), isLog ? "logged" : "submitted");
    await advance(orm, request.id, 0, actorOf(viewer));
    return { number: request.number };
  });
  if ("error" in result) return { error: result.error };
  redirect(`/requests/${result.number}`);
}

/** Email the applicant when their request needs them or is finished. Queued in the caller's transaction. */
async function tellApplicant(orm: Orm, requestId: string) {
  const r = await orm.Request.where({ id: requestId }).include("applicant").first();
  if (!r?.applicant) return;
  const what = r.status === "APPROVED" ? "was approved" : r.status === "REJECTED" ? "was rejected" : r.status === "CHANGES_REQUESTED" ? "needs changes from you" : null;
  if (!what) return;
  const link = `${process.env.APP_URL ?? "http://localhost:3000"}/requests/${r.number}`;
  await sendMail(r.applicant.email, `${requestCode(r.number)} ${what}`, `Your request "${r.title}" ${what}.\n\nOpen it: ${link}\n`, orm);
}

async function loadForAction(orm: Orm, viewer: Viewer, requestId: string) {
  const request = await orm.Request.where({ id: requestId }).first();
  if (!request) return null;
  const steps = await orm.RequestStep.where({ requestId }).orderBy((s) => s.position.asc()).all();
  if (!canSeeRequest(viewer, request, steps)) return null;
  return { request, steps };
}

export async function decideAction(requestId: string, decision: "approve" | "reject" | "changes", _: FormState, data: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  const note = str(data, "note");
  if (decision !== "approve" && !note) return { error: decision === "reject" ? "Say why it's rejected." : "Say what needs changing." };
  const result = await db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const loaded = await loadForAction(orm, viewer, requestId);
    if (!loaded) return { error: "Not found." };
    const step = actionableStep(viewer, loaded.request, loaded.steps);
    if (!step) return { error: "This request isn't waiting on you. Check which role you're acting as." };
    const status = decision === "approve" ? "APPROVED" : decision === "reject" ? "REJECTED" : "CHANGES_REQUESTED";
    // guard against two people deciding at once
    const won = await orm.RequestStep.where({ id: step.id, status: "PENDING" }).updateFirst({ status, actedById: viewer.user.id, actedAsId: viewer.acting?.id ?? null, actedAt: new Date(), note: note || null });
    if (!won) return { error: "Someone acted on this a moment ago. Reload to see it." };
    await logEvent(orm, requestId, actorOf(viewer), decision === "approve" ? "approved" : decision === "reject" ? "rejected" : "changes_requested", note);
    if (decision === "approve") await advance(orm, requestId, step.position + 1, actorOf(viewer));
    else if (decision === "reject") {
      await orm.RequestStep.where({ requestId, status: "WAITING" }).updateAll({ status: "CANCELLED" });
      await orm.Request.where({ id: requestId }).updateFirst({ status: "REJECTED", closedAt: new Date(), updatedAt: new Date() });
    } else await orm.Request.where({ id: requestId }).updateFirst({ status: "CHANGES_REQUESTED", updatedAt: new Date() });
    await tellApplicant(orm, requestId);
    return { number: loaded.request.number };
  });
  if ("error" in result) return { error: result.error };
  revalidatePath(`/requests/${result.number}`);
  return { ok: "Done." };
}

export async function resubmitAction(requestId: string, _: FormState, data: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  const upload = await readUploads(data);
  if ("error" in upload) return { error: upload.error };
  const result = await db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const request = await orm.Request.where({ id: requestId }).include("category").first();
    if (!request || request.applicantId !== viewer.user.id) return { error: "Not found." };
    if (request.status !== "CHANGES_REQUESTED") return { error: "Nobody asked for changes on this request." };
    const read = readBody(((request.category?.fields ?? []) as FieldDef[]), request.category?.needsDates ?? false, data);
    if ("error" in read) return { error: read.error };
    const step = await orm.RequestStep.where({ requestId, status: "CHANGES_REQUESTED" }).first();
    if (!step) return { error: "Nobody asked for changes on this request." };
    await orm.Request.where({ id: requestId }).updateFirst({ ...read.body, status: "PENDING", updatedAt: new Date() });
    const room = await filesRoom(orm, requestId, upload.files.length);
    if (room) return { error: room };
    await storeFiles(orm, upload.files, { requestId, ownerId: request.applicantId, uploadedById: viewer.user.id });
    await orm.RequestStep.where({ id: step.id }).updateFirst({ status: "PENDING", actedById: null, actedAsId: null, actedAt: null });
    await logEvent(orm, requestId, actorOf(viewer), "resubmitted", str(data, "note"));
    return { number: request.number };
  });
  if ("error" in result) return { error: result.error };
  revalidatePath(`/requests/${result.number}`);
  return { ok: "Sent back for review." };
}

export async function withdrawAction(requestId: string, _state: FormState): Promise<FormState> {
  const viewer = await requireViewer();
  const result = await db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const request = await orm.Request.where({ id: requestId }).first();
    if (!request) return { error: "Not found." };
    if (request.applicantId !== viewer.user.id && !can(viewer, "requests.request.manage", request.unitPath)) return { error: "Only the person who filed it can withdraw it." };
    if (request.status !== "PENDING" && request.status !== "CHANGES_REQUESTED") return { error: "It's already closed." };
    await orm.RequestStep.where((s) => and(s.requestId.eq(requestId), or(s.status.eq("PENDING"), s.status.eq("WAITING"), s.status.eq("CHANGES_REQUESTED")))).updateAll({ status: "CANCELLED" });
    await orm.Request.where({ id: requestId }).updateFirst({ status: "WITHDRAWN", closedAt: new Date(), updatedAt: new Date() });
    await logEvent(orm, requestId, actorOf(viewer), "withdrawn");
    return { number: request.number };
  });
  if ("error" in result) return { error: result.error };
  revalidatePath(`/requests/${result.number}`);
  return { ok: "Withdrawn." };
}

/** Hand the current stop to one named person: by its approver, or by a request manager for stuck requests. */
export async function forwardAction(requestId: string, _: FormState, data: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  const lookup = str(data, "person").toLowerCase();
  const note = str(data, "note");
  const result = await db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const loaded = await loadForAction(orm, viewer, requestId);
    if (!loaded) return { error: "Not found." };
    const pending = loaded.steps.find((s) => s.status === "PENDING");
    if (!pending) return { error: "Nothing is waiting on this request." };
    const mine = actionableStep(viewer, loaded.request, loaded.steps);
    if (!mine && !can(viewer, "requests.request.manage", loaded.request.unitPath)) return { error: "Only whoever it's waiting on, or a request manager, can forward it." };
    const target = await orm.User.where((u) => or(u.username.eq(lookup), u.email.eq(lookup), u.fetId.eq(lookup.toUpperCase()))).first();
    if (!target || target.status !== "ACTIVE" || target.kind !== "STAFF") return { error: "No active staff member found with that username, email or FET ID." };
    if (target.id === loaded.request.applicantId) return { error: "It can't go to the person who filed it." };
    if (target.isSuperAdmin) return { error: "The administrator doesn't take part in approvals." };
    await orm.RequestStep.where({ id: pending.id }).updateFirst({ userId: target.id });
    await logEvent(orm, requestId, actorOf(viewer), "forwarded", `To ${target.name}${note ? `: ${note}` : ""}`);
    return { number: loaded.request.number };
  });
  if ("error" in result) return { error: result.error };
  revalidatePath(`/requests/${result.number}`);
  return { ok: "Forwarded." };
}

export async function commentAction(requestId: string, _: FormState, data: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  const body = str(data, "body");
  if (!body) return { error: "Write something first." };
  if (body.length > 4000) return { error: "That's too long." };
  const result = await db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const loaded = await loadForAction(orm, viewer, requestId);
    if (!loaded) return { error: "Not found." };
    const internal = data.get("internal") === "on" && loaded.request.applicantId !== viewer.user.id;
    await logEvent(orm, requestId, actorOf(viewer), "comment", body, internal ? "INTERNAL" : "PUBLIC");
    return { number: loaded.request.number };
  });
  if ("error" in result) return { error: result.error };
  revalidatePath(`/requests/${result.number}`);
  return { ok: "Posted." };
}

async function filesRoom(orm: Orm, requestId: string, adding: number) {
  const have = await orm.Attachment.where((a) => and(a.requestId.eq(requestId), a.deletedAt.isNull())).aggregate((a) => ({ n: a.count() }));
  return have.n + adding > MAX_FILES * 2 ? `A request holds at most ${MAX_FILES * 2} files.` : null;
}

/** More evidence while a request is open: by the applicant, or by whoever it waits on. */
export async function addFilesAction(requestId: string, _: FormState, data: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  const upload = await readUploads(data);
  if ("error" in upload) return { error: upload.error };
  if (!upload.files.length) return { error: "Choose a file first." };
  const result = await db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const loaded = await loadForAction(orm, viewer, requestId);
    if (!loaded) return { error: "Not found." };
    const { request, steps } = loaded;
    if (request.status !== "PENDING" && request.status !== "CHANGES_REQUESTED" && request.status !== "LOGGED") return { error: "It's closed, so files can't be added." };
    if (request.applicantId !== viewer.user.id && !actionableStep(viewer, request, steps)) return { error: "Only the applicant, or whoever it's waiting on, can add files." };
    const room = await filesRoom(orm, requestId, upload.files.length);
    if (room) return { error: room };
    const rows = await storeFiles(orm, upload.files, { requestId, ownerId: request.applicantId, uploadedById: viewer.user.id });
    await logEvent(orm, requestId, actorOf(viewer), "files_added", rows.map((r) => r.name).join(", "));
    return { number: request.number };
  });
  if ("error" in result) return { error: result.error };
  revalidatePath(`/requests/${result.number}`);
  return { ok: "Added." };
}
