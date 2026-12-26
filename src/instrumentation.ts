// Background work for this app instance: the mail queue every few seconds, file retention hourly.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { drainMail } = await import("./lib/mail");
  const { purgeExpiredFiles, sweepOrphanFiles } = await import("./lib/files");
  const every = (ms: number, job: () => Promise<unknown>) => setInterval(() => void job().catch((e) => console.error("[worker]", e)), ms).unref();
  every(5_000, () => drainMail());
  every(60 * 60_000, () => purgeExpiredFiles());
  every(60 * 60_000, () => sweepOrphanFiles());
  // sent mail holds codes and links; keep a month for the outbox, then drop it
  every(60 * 60_000, async () => {
    const { db } = await import("./lib/db");
    const { and } = await import("@prisma/orm-postgres/orm-client");
    await db.orm.public.MailJob.where((m) => and(m.status.eq("SENT"), m.createdAt.lt(new Date(Date.now() - 30 * 864e5)))).deleteAll();
  });
}
