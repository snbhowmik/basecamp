import { db } from "@/lib/db";
import { Lost } from "@/components/app/lost";
import { can, requireViewer } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { Badge, Card, Empty, fmtDateTime, PageHeader, Table, Td } from "@/components/app/bits";
import { ActionForm, Field } from "@/components/app/form";
import { Input } from "@/components/ui/input";
import { clearSmtpAction, retryFailedAction, saveSmtpAction, testMailAction } from "./actions";

export const metadata = { title: "Email" };

const TONE = { PENDING: "wait", SENDING: "info", SENT: "ok", FAILED: "bad" } as const;

export default async function EmailPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const viewer = await requireViewer();
  if (!can(viewer, "core.email.manage")) return <Lost kind="denied" what="email settings" />;
  const orm = db.orm.public;
  const sp = await searchParams;
  const smtp = (await getSettings(orm)).smtp;
  const status = ["PENDING", "SENDING", "SENT", "FAILED"].includes(sp.status ?? "") ? (sp.status as keyof typeof TONE) : null;
  const jobs = await (status ? orm.MailJob.where({ status }) : orm.MailJob).orderBy((m) => m.createdAt.desc()).limit(100).all();
  const counts = Object.fromEntries(await Promise.all((Object.keys(TONE) as (keyof typeof TONE)[]).map(async (s) => [s, (await orm.MailJob.where({ status: s }).aggregate((a) => ({ n: a.count() }))).n])));
  const source = smtp?.host ? `${smtp.host}:${smtp.port}` : process.env.SMTP_URL ? "SMTP_URL from the server's environment" : "Nowhere: mail is only written to the server log";
  return (
    <>
      <PageHeader title="Email" lead="Codes, invites and request updates go out from here. Mail is queued and retried, so a slow mail server never holds anyone up." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Outgoing mail server">
          <p className="mb-4 text-sm text-muted-foreground">Sending through: <b className="text-foreground">{source}</b></p>
          <ActionForm action={saveSmtpAction} submit="Save">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_7rem]">
              <Field label="Server" htmlFor="host"><Input id="host" name="host" required defaultValue={smtp?.host} placeholder="smtp.office365.com" className="h-11" /></Field>
              <Field label="Port" htmlFor="port"><Input id="port" name="port" required inputMode="numeric" defaultValue={smtp?.port ?? 587} className="h-11" /></Field>
            </div>
            <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="secure" defaultChecked={smtp?.secure} className="size-4" /> TLS from the start (port 465). Leave off for 587, which upgrades itself.</label>
            <Field label="Username" htmlFor="user"><Input id="user" name="user" defaultValue={smtp?.user} autoComplete="off" className="h-11" /></Field>
            <Field label="Password" htmlFor="password" hint={smtp?.password ? "Saved and encrypted. Leave empty to keep it." : undefined}><Input id="password" name="password" type="password" autoComplete="new-password" className="h-11" /></Field>
            <Field label="Mail comes from" htmlFor="from"><Input id="from" name="from" required defaultValue={smtp?.from} placeholder="BaseCamp <basecamp@srmist.edu.in>" className="h-11" /></Field>
          </ActionForm>
          {smtp && <ActionForm action={clearSmtpAction} submit="Clear these settings" variant="outline" confirm="Clear the mail server settings?" className="mt-4 border-t pt-4" />}
        </Card>
        <Card title="Send a test">
          <ActionForm action={testMailAction} submit="Send test email">
            <Field label="To" htmlFor="to" hint={`Leave empty to send it to ${viewer.user.email}.`}><Input id="to" name="to" type="email" className="h-11" /></Field>
          </ActionForm>
        </Card>
        <Card title="Outbox" className="lg:col-span-2">
          <nav aria-label="Filter by status" className="mb-4 flex flex-wrap gap-2 text-sm">
            <a href="/framework/email" className={`rounded-full border px-3 py-1.5 ${!status ? "border-primary bg-accent font-semibold" : ""}`}>All</a>
            {(Object.keys(TONE) as (keyof typeof TONE)[]).map((s) => (
              <a key={s} href={`/framework/email?status=${s}`} className={`rounded-full border px-3 py-1.5 ${status === s ? "border-primary bg-accent font-semibold" : ""}`}>{s[0] + s.slice(1).toLowerCase()} {counts[s]}</a>
            ))}
          </nav>
          {counts.FAILED > 0 && <ActionForm action={retryFailedAction} submit={`Retry ${counts.FAILED} failed`} variant="outline" className="mb-4" />}
          {jobs.length ? (
            <Table head={["Queued", "To", "Subject", "Status"]}>
              {jobs.map((j) => (
                <tr key={j.id}>
                  <Td className="text-sm whitespace-nowrap">{fmtDateTime(j.createdAt)}</Td>
                  <Td className="break-all">{j.to}</Td>
                  {/* subjects of code emails carry the code; hide it from the outbox */}
                  <Td>{j.subject.replace(/^\d{6} is your/, "•••••• is your")}</Td>
                  <Td>
                    <Badge tone={TONE[j.status]}>{j.status[0] + j.status.slice(1).toLowerCase()}</Badge>
                    {j.attempts > 1 && <span className="block text-sm text-muted-foreground">{j.attempts} tries</span>}
                    {j.lastError && j.status !== "SENT" && <span className="block max-w-xs text-sm break-words text-destructive">{j.lastError}</span>}
                  </Td>
                </tr>
              ))}
            </Table>
          ) : <Empty>Nothing here.</Empty>}
        </Card>
      </div>
    </>
  );
}
