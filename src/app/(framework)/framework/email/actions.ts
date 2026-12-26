"use server";

import { revalidatePath } from "next/cache";
import { and } from "@prisma/orm-postgres/orm-client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { can, requireViewer } from "@/lib/auth";
import { drainMail, transport } from "@/lib/mail";
import { seal } from "@/lib/secret";
import { getSettings, setSetting, type Smtp } from "@/lib/settings";
import type { FormState } from "@/components/app/form";

const str = (d: FormData, k: string) => String(d.get(k) ?? "").trim();

async function gate() {
  const viewer = await requireViewer();
  return can(viewer, "core.email.manage") ? viewer : null;
}

function readSmtp(data: FormData, current: Smtp | null): Smtp | { error: string } {
  const host = str(data, "host");
  const port = Number(str(data, "port"));
  const from = str(data, "from");
  if (!host) return { error: "Enter the mail server, e.g. smtp.office365.com." };
  if (!Number.isInteger(port) || port < 1 || port > 65535) return { error: "Enter the port, usually 587 or 465." };
  if (!from.includes("@")) return { error: "Enter who mail comes from, e.g. BaseCamp <basecamp@srmist.edu.in>." };
  const password = String(data.get("password") ?? "");
  return { host, port, secure: data.get("secure") === "on", user: str(data, "user"), from, password: password ? seal(password) : current?.password ?? null };
}

export async function saveSmtpAction(_: FormState, data: FormData): Promise<FormState> {
  const viewer = await gate();
  if (!viewer) return { error: "You can't change mail settings." };
  const orm = db.orm.public;
  const smtp = readSmtp(data, (await getSettings(orm)).smtp);
  if ("error" in smtp) return { error: smtp.error };
  await db.transaction(async (tx) => {
    await setSetting(tx.orm.public, "smtp", smtp);
    await audit(tx.orm.public, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: "settings.smtp_changed", entityType: "setting", entityId: "smtp", detail: { host: smtp.host, port: smtp.port, secure: smtp.secure, user: smtp.user, from: smtp.from, passwordChanged: !!data.get("password") } });
  });
  revalidatePath("/framework/email");
  return { ok: "Saved. New mail goes out through this server." };
}

export async function clearSmtpAction(_state: FormState): Promise<FormState> {
  const viewer = await gate();
  if (!viewer) return { error: "You can't change mail settings." };
  await db.transaction(async (tx) => {
    await tx.orm.public.Setting.where({ key: "smtp" }).deleteAll();
    await audit(tx.orm.public, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: "settings.smtp_cleared", entityType: "setting", entityId: "smtp" });
  });
  revalidatePath("/framework/email");
  return { ok: "Cleared." };
}

/** Sends straight away (not through the queue) so a bad setting shows its error here. */
export async function testMailAction(_: FormState, data: FormData): Promise<FormState> {
  const viewer = await gate();
  if (!viewer) return { error: "You can't change mail settings." };
  const to = str(data, "to").toLowerCase() || viewer.user.email;
  const t = await transport(db.orm.public);
  if (!t) return { error: "No mail server is set up, so mail only goes to the server log." };
  try {
    await t.send(to, "BaseCamp test email", `This is a test from BaseCamp, sent by ${viewer.user.name}. If you can read it, mail works.`);
  } catch (e) {
    return { error: `The server refused it: ${String(e).slice(0, 300)}` };
  }
  await audit(db.orm.public, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: "settings.smtp_tested", entityType: "setting", entityId: "smtp", detail: { to } });
  return { ok: `Sent to ${to} through ${t.label}.` };
}

export async function retryFailedAction(_state: FormState): Promise<FormState> {
  const viewer = await gate();
  if (!viewer) return { error: "You can't manage the outbox." };
  const orm = db.orm.public;
  const n = await orm.MailJob.where((m) => and(m.status.eq("FAILED"))).updateAll({ status: "PENDING", attempts: 0, runAfter: new Date() });
  await audit(orm, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: "mail.retried", entityType: "mail", detail: { count: Array.isArray(n) ? n.length : n } });
  void drainMail().catch(() => {});
  revalidatePath("/framework/email");
  return { ok: "Queued again." };
}
