import { filesExpireAt } from "@/lib/files";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cn } from "cn";
import { db } from "@/lib/db";
import { can, requireViewer } from "@/lib/auth";
import type { FieldDef } from "@/lib/fields";
import { allUnits, unitDisplayById, unitLabel, unitMap } from "@/lib/org";
import { canSeeRequest } from "@/lib/requests";
import { actionableStep, requestCode } from "@/lib/workflow";
import { Badge, Card, fmtDate, fmtDateTime, PageHeader, StatusBadge } from "@/components/app/bits";
import { ActionForm, Field } from "@/components/app/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { RequestFields } from "../request-fields";
import { addFilesAction, commentAction, decideAction, forwardAction, resubmitAction, withdrawAction } from "../actions";
import { FilesInput } from "../request-fields";

const EVENT_TEXT: Record<string, string> = {
  submitted: "filed the request", logged: "recorded it", approved: "approved", rejected: "rejected", changes_requested: "asked for changes",
  resubmitted: "sent it back with changes", forwarded: "forwarded it", withdrawn: "withdrew it", comment: "commented", completed: "Fully approved", files_added: "added files",
};

export async function generateMetadata({ params }: { params: Promise<{ number: string }> }) {
  const n = Number((await params).number);
  return { title: Number.isInteger(n) ? requestCode(n) : "Request" };
}

export default async function RequestPage({ params }: { params: Promise<{ number: string }> }) {
  const viewer = await requireViewer();
  const number = Number((await params).number);
  if (!Number.isInteger(number)) notFound();
  const orm = db.orm.public;
  const request = await orm.Request.where({ number }).include("applicant").include("category").first();
  if (!request) notFound();
  const steps = await orm.RequestStep.where({ requestId: request.id }).orderBy((s) => s.position.asc()).all();
  if (!canSeeRequest(viewer, request, steps)) notFound();
  const isApplicant = request.applicantId === viewer.user.id;
  const events = (await orm.RequestEvent.where({ requestId: request.id }).orderBy((e) => e.createdAt.asc()).all()).filter((e) => !isApplicant || e.visibility === "PUBLIC");

  const units = await allUnits(orm);
  const byUnit = unitMap(units);
  const uploaders = (await orm.Attachment.where({ requestId: request.id }).select("uploadedById").all()).map((a) => a.uploadedById);
  const personIds = [...new Set([...events.map((e) => e.actorId), ...steps.map((s) => s.actedById), ...steps.map((s) => s.userId), ...uploaders].filter((x): x is string => !!x))];
  const people = new Map((personIds.length ? await orm.User.where((u) => u.id.in(personIds)).select("id", "name").all() : []).map((p) => [p.id, p.name]));
  const asIds = [...new Set([...events.map((e) => e.actedAsId), ...steps.map((s) => s.actedAsId)].filter((x): x is string => !!x))];
  const actedAs = new Map((asIds.length ? await orm.RoleAssignment.where((a) => a.id.in(asIds)).include("role").all() : []).map((a) => [a.id, `${a.role?.name}, ${unitDisplayById(byUnit, a.orgUnitId)}`]));
  const roleIds = [...new Set(steps.map((s) => s.roleId).filter((x): x is string => !!x))];
  const roles = new Map((roleIds.length ? await orm.Role.where((r) => r.id.in(roleIds)).select("id", "name").all() : []).map((r) => [r.id, r.name]));
  // who holds the pending step, so the applicant can see whose desk it's on
  const pending = steps.find((s) => s.status === "PENDING");
  const holders = pending?.roleId && pending.unitId && !pending.userId
    ? await orm.RoleAssignment.where({ roleId: pending.roleId, orgUnitId: pending.unitId }).include("user").all().then((xs) => xs.filter((x) => !x.validUntil || x.validUntil > new Date()).map((x) => x.user?.name).filter(Boolean))
    : [];

  const mine = actionableStep(viewer, request, steps);
  const manager = can(viewer, "requests.request.manage", request.unitPath);
  const open = request.status === "PENDING" || request.status === "CHANGES_REQUESTED";
  const defs = (request.category?.fields ?? []) as FieldDef[];
  const values = (request.fields ?? {}) as Record<string, string>;
  const files = await orm.Attachment.where({ requestId: request.id }).orderBy((a) => a.createdAt.asc()).all();
  const canAddFiles = (isApplicant || !!mine) && (open || request.status === "LOGGED");
  const hasLetter = request.status === "APPROVED" && !!request.category?.needsDates;
  const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`);

  return (
    <>
      <PageHeader
        title={request.title}
        lead={<>{requestCode(request.number)} · {request.category?.name} · filed {fmtDateTime(request.createdAt)}</>}
        actions={<span className="flex flex-wrap items-center gap-3">
          {hasLetter && <a className="inline-flex h-10 items-center rounded-lg bg-primary px-4 font-semibold text-primary-foreground hover:bg-primary/80" href={`/requests/${request.number}/letter`}>OD letter (PDF)</a>}
          <StatusBadge status={request.status} />
        </span>}
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="space-y-6">
          <Card title="Request">
            <dl className="grid grid-cols-1 gap-y-2 sm:grid-cols-[10rem_minmax(0,1fr)]">
              <dt className="text-muted-foreground">Filed by</dt>
              <dd>{isApplicant ? request.applicant?.name : <Link className="text-link" href={`/people/${request.applicantId}`}>{request.applicant?.name}</Link>}
                {request.applicant?.regNo && <span className="ml-2 font-mono text-sm text-muted-foreground">{request.applicant.regNo}</span>}
                <span className="block text-sm text-muted-foreground">{unitLabel(byUnit, request.applicant?.orgUnitId, 4)}</span></dd>
              {request.fromDate && (<><dt className="text-muted-foreground">Dates</dt><dd>{fmtDate(request.fromDate)} to {fmtDate(request.toDate)}</dd></>)}
              {defs.map((f) => values[f.key] ? (
                <div key={f.key} className="contents"><dt className="text-muted-foreground">{f.label}</dt><dd className="break-words whitespace-pre-wrap">{f.type === "url" ? <a className="text-link" href={values[f.key]} rel="noreferrer noopener" target="_blank">{values[f.key]}</a> : values[f.key]}</dd></div>
              ) : null)}
            </dl>
            {request.details && <p className="mt-4 border-t pt-4 whitespace-pre-wrap">{request.details}</p>}
          </Card>

          {(files.length > 0 || canAddFiles) && (
            <Card title="Files">
              {files.length ? (
                <ul className="divide-y">
                  {files.map((f) => (
                    <li key={f.id} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2">
                      {f.deletedAt ? <span className="text-muted-foreground line-through">{f.name}</span> : <a className="text-link break-all" href={`/files/${f.id}`} target="_blank" rel="noreferrer">{f.name}</a>}
                      <span className="text-sm text-muted-foreground">{f.deletedAt ? `Removed ${fmtDate(f.deletedAt)}` : `${kb(f.size)} · ${people.get(f.uploadedById) ?? (f.uploadedById === request.applicantId ? request.applicant?.name : "")}`}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-muted-foreground">No files.</p>}
              {request.category && files.some((f) => !f.deletedAt) && <p className="mt-2 text-sm text-muted-foreground">{retentionNote(request)}</p>}
              {canAddFiles && request.status !== "CHANGES_REQUESTED" && (
                <ActionForm action={addFilesAction.bind(null, request.id)} submit="Add files" variant="outline" resetOnOk className="mt-4 border-t pt-4">
                  <FilesInput label="Add files" />
                </ActionForm>
              )}
            </Card>
          )}

          {isApplicant && request.status === "CHANGES_REQUESTED" && (
            <Card title="Make the changes asked for">
              <ActionForm action={resubmitAction.bind(null, request.id)} submit="Send back for review">
                <RequestFields defs={defs} needsDates={request.category?.needsDates ?? false} values={{ ...request, fields: values }} />
                <Field label="Note to the approver" htmlFor="note"><Input id="note" name="note" className="h-11" /></Field>
              </ActionForm>
            </Card>
          )}

          <Card title="Activity">
            <ol className="space-y-4">
              {events.map((e) => (
                <li key={e.id} className={cn("border-l-2 pl-3", e.visibility === "INTERNAL" ? "border-gold" : e.type === "rejected" ? "border-destructive" : e.type === "approved" || e.type === "completed" ? "border-ok" : "border-border")}>
                  <p>
                    {e.type === "completed" ? <b>Fully approved</b> : <><b>{e.actorId ? people.get(e.actorId) ?? "Someone" : "BaseCamp"}</b> {EVENT_TEXT[e.type] ?? e.type}</>}
                    {e.actedAsId && actedAs.get(e.actedAsId) && <span className="text-muted-foreground"> as {actedAs.get(e.actedAsId)}</span>}
                    {e.visibility === "INTERNAL" && <span className="ml-2"><Badge tone="gold">Staff only</Badge></span>}
                  </p>
                  {e.note && <p className="mt-1 whitespace-pre-wrap">{e.note}</p>}
                  <p className="text-sm text-muted-foreground">{fmtDateTime(e.createdAt)}</p>
                </li>
              ))}
            </ol>
            <ActionForm action={commentAction.bind(null, request.id)} submit="Post comment" resetOnOk className="mt-5 border-t pt-4">
              <Field label="Comment" htmlFor="body"><Textarea id="body" name="body" rows={3} required /></Field>
              {!isApplicant && <label className="flex items-center gap-2"><input type="checkbox" name="internal" className="size-4" /> Staff only, hidden from {request.applicant?.name}</label>}
            </ActionForm>
          </Card>
        </div>

        <div className="space-y-6">
          {mine && open && request.status === "PENDING" && (
            <Card title="Your decision" className="border-primary">
              <p className="mb-3 text-muted-foreground">It&apos;s waiting on you{viewer.acting && !mine.userId ? ` as ${viewer.acting.roleName}, ${viewer.acting.unitName}` : ""}.</p>
              <ActionForm action={decideAction.bind(null, request.id, "approve")} submit="Approve">
                <Field label="Note (optional)" htmlFor="approve-note"><Input id="approve-note" name="note" className="h-11" /></Field>
              </ActionForm>
              <details className="mt-4 border-t pt-3">
                <summary className="font-semibold text-primary">Ask for changes</summary>
                <ActionForm action={decideAction.bind(null, request.id, "changes")} submit="Send back" variant="outline" className="mt-3">
                  <Field label="What needs changing" htmlFor="changes-note"><Textarea id="changes-note" name="note" required /></Field>
                </ActionForm>
              </details>
              <details className="mt-3 border-t pt-3">
                <summary className="font-semibold text-destructive">Reject</summary>
                <ActionForm action={decideAction.bind(null, request.id, "reject")} submit="Reject" variant="destructive" className="mt-3">
                  <Field label="Why" htmlFor="reject-note"><Textarea id="reject-note" name="note" required /></Field>
                </ActionForm>
              </details>
            </Card>
          )}

          <Card title="Route">
            {steps.length ? (
              <ol className="space-y-3">
                {steps.map((s) => (
                  <li key={s.id} className="flex gap-3">
                    <span className={cn("figures mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-sm", s.status === "PENDING" ? "bg-gold text-card" : s.status === "APPROVED" ? "bg-ok text-card" : s.status === "REJECTED" ? "bg-destructive text-card" : "bg-muted text-muted-foreground")}>{s.position}</span>
                    <div className="min-w-0">
                      <p className="font-semibold">{s.userId ? people.get(s.userId) : roles.get(s.roleId ?? "") ?? "Role removed"}{s.participation === "NOTIFY" && <span className="font-normal text-muted-foreground"> (informed)</span>}</p>
                      <p className="text-sm text-muted-foreground">
                        {s.unitId ? unitDisplayById(byUnit, s.unitId) : s.userId ? "Forwarded" : s.status === "PENDING" ? "Nobody holds this role yet" : ""}
                      </p>
                      <p className="mt-0.5"><StatusBadge status={s.status} />{s.actedById && <span className="ml-2 text-sm text-muted-foreground">{people.get(s.actedById)}, {fmtDate(s.actedAt)}</span>}</p>
                      {s.status === "PENDING" && holders.length > 0 && <p className="mt-1 text-sm text-muted-foreground">With {holders.join(", ")}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            ) : <p className="text-muted-foreground">No approval needed.</p>}
          </Card>

          {open && (mine || manager) && pending && (
            <Card title="Forward">
              <ActionForm action={forwardAction.bind(null, request.id)} submit="Forward" resetOnOk>
                <p className="text-muted-foreground">Hand this stop to one staff member. It waits on them instead.</p>
                <Field label="To" htmlFor="person" hint="Username, email or FET ID."><Input id="person" name="person" required className="h-11" /></Field>
                <Field label="Note" htmlFor="fwd-note"><Input id="fwd-note" name="note" className="h-11" /></Field>
              </ActionForm>
            </Card>
          )}

          {open && (isApplicant || manager) && (
            <ActionForm action={withdrawAction.bind(null, request.id)} submit="Withdraw request" variant="outline" confirm="Withdraw this request? It can't be reopened." />
          )}
        </div>
      </div>
    </>
  );
}

function retentionNote(r: Parameters<typeof filesExpireAt>[0] & { category: NonNullable<Parameters<typeof filesExpireAt>[0]["category"]> }) {
  const at = filesExpireAt(r);
  if (at) return `These files will be deleted on ${fmtDate(at)}.`;
  const c = r.category;
  const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;
  const approved = c.filesDaysApproved === null ? "kept for good once approved" : `deleted ${days(c.filesDaysApproved)} after ${c.needsDates ? "the last OD day" : "approval"}`;
  if (r.closedAt) return "These files are kept for good.";
  return `Files on this type of request are ${approved}, or ${days(c.filesDaysDeclined)} after it's rejected or withdrawn.`;
}
