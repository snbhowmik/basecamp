import nodemailer from "nodemailer";
import { and } from "@prisma/orm-postgres/orm-client";
import { db, type Orm } from "./db";
import { getSettings, type Smtp } from "./settings";
import { unseal } from "./secret";

type Transport = { send: (to: string, subject: string, text: string) => Promise<unknown>; label: string };
let cached: { key: string; t: Transport } | null = null;

/** Mail settings from Framework > Email win; otherwise SMTP_URL from the environment; otherwise the server log. */
export async function transport(orm: Orm = db.orm.public, override?: Smtp): Promise<Transport | null> {
  const smtp = override ?? (await getSettings(orm)).smtp;
  const key = JSON.stringify(smtp ?? process.env.SMTP_URL ?? null);
  if (cached?.key === key) return cached.t;
  let t: Transport | null = null;
  if (smtp?.host) {
    const tr = nodemailer.createTransport({ host: smtp.host, port: smtp.port, secure: smtp.secure, auth: smtp.user ? { user: smtp.user, pass: smtp.password ? unseal(smtp.password) : "" } : undefined });
    t = { label: `${smtp.host}:${smtp.port}`, send: (to, subject, text) => tr.sendMail({ from: smtp.from, to, subject, text }) };
  } else if (process.env.SMTP_URL) {
    const tr = nodemailer.createTransport(process.env.SMTP_URL);
    const from = process.env.MAIL_FROM ?? "BaseCamp <no-reply@localhost>";
    t = { label: "SMTP_URL from the environment", send: (to, subject, text) => tr.sendMail({ from, to, subject, text }) };
  }
  if (!override) cached = t ? { key, t } : null;
  return t;
}
const MAX_ATTEMPTS = 6;

/** Queue a mail. It goes out within seconds; failures are retried with backoff by the worker. */
export async function sendMail(to: string, subject: string, text: string, orm: Orm = db.orm.public) {
  await orm.MailJob.create({ to, subject, text });
  setTimeout(() => void drainMail().catch(() => {}), 250);
}

async function deliver(orm: Orm, to: string, subject: string, text: string) {
  const t = await transport(orm);
  if (!t) {
    // shortcut: with no mail set up, mail is printed to the server log; set it up in Framework > Email anywhere real
    console.info(`[mail] to=${to} subject=${subject}\n${text}`);
    return;
  }
  await t.send(to, subject, text);
}

let draining = false;
/** Send what is due. Each job is claimed with a conditional update, so several app instances can run this at once. */
export async function drainMail(orm: Orm = db.orm.public) {
  if (draining) return;
  draining = true;
  try {
    const now = new Date();
    // a worker that died mid-send leaves SENDING behind; take those back after 5 minutes
    await orm.MailJob.where((m) => and(m.status.eq("SENDING"), m.runAfter.lt(new Date(now.getTime() - 5 * 60_000)))).updateAll({ status: "PENDING" });
    const due = await orm.MailJob.where((m) => and(m.status.eq("PENDING"), m.runAfter.lte(now))).orderBy((m) => m.runAfter.asc()).limit(20).all();
    for (const job of due) {
      const claimed = await orm.MailJob.where({ id: job.id, status: "PENDING" }).updateFirst({ status: "SENDING", runAfter: new Date() });
      if (!claimed) continue;
      try {
        await deliver(orm, job.to, job.subject, job.text);
        await orm.MailJob.where({ id: job.id }).updateFirst({ status: "SENT", sentAt: new Date(), attempts: job.attempts + 1, lastError: null });
      } catch (e) {
        const attempts = job.attempts + 1;
        await orm.MailJob.where({ id: job.id }).updateFirst({
          status: attempts >= MAX_ATTEMPTS ? "FAILED" : "PENDING",
          attempts,
          lastError: String(e).slice(0, 500),
          runAfter: new Date(Date.now() + 2 ** attempts * 30_000), // 1, 2, 4, 8, 16 minutes
        });
      }
    }
  } finally {
    draining = false;
  }
}
