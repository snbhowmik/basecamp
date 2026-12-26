import { db } from "@/lib/db";
import { requireViewer } from "@/lib/auth";
import { Card, fmtDateTime, PageHeader } from "@/components/app/bits";
import { ActionForm, Field } from "@/components/app/form";
import { Input } from "@/components/ui/input";
import QRCode from "qrcode";
import { unseal } from "@/lib/secret";
import { otpauthUrl } from "@/lib/totp";
import { changePasswordAction, confirmTwoFactorAction, disableTwoFactorAction, endOtherSessionsAction, newRecoveryCodesAction, startTwoFactorAction } from "./actions";

export const metadata = { title: "Account" };

export default async function AccountPage() {
  const viewer = await requireViewer();
  const sessions = await db.orm.public.Session.where({ userId: viewer.user.id }).orderBy((s) => s.createdAt.desc()).all();
  const u = viewer.user;
  const me = await db.orm.public.User.where({ id: u.id }).select("totpSecret", "totpEnabledAt", "recoveryCodes").first();
  const settingUp = !!me?.totpSecret && !me.totpEnabledAt;
  const secret = settingUp ? unseal(me!.totpSecret!) : null;
  const qr = secret ? await QRCode.toDataURL(otpauthUrl(secret, u.username ?? u.email), { margin: 1, width: 220 }) : null;
  const left = ((me?.recoveryCodes ?? []) as string[]).length;
  return (
    <>
      <PageHeader title="Account" lead="Your name and ID numbers are kept by the office. Ask them to correct anything wrong." />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card title="You">
          <dl className="grid grid-cols-[9rem_minmax(0,1fr)] gap-y-2">
            <dt className="text-muted-foreground">Name</dt><dd>{u.name}</dd>
            <dt className="text-muted-foreground">Signs in as</dt><dd>{u.username ?? u.email}</dd>
            <dt className="text-muted-foreground">Email</dt><dd className="break-words">{u.email}</dd>
            {u.regNo && (<><dt className="text-muted-foreground">Register no.</dt><dd className="font-mono">{u.regNo}</dd></>)}
            {u.fetId && (<><dt className="text-muted-foreground">FET ID</dt><dd className="font-mono">{u.fetId}</dd></>)}
            <dt className="text-muted-foreground">Roles</dt><dd>{viewer.isSuperAdmin ? "Administrator" : viewer.assignments.map((a) => `${a.roleName}, ${a.unitName}`).join(" · ") || "None"}</dd>
          </dl>
        </Card>
        <Card title="Change password">
          <ActionForm action={changePasswordAction} submit="Change password">
            <Field label="Current password" htmlFor="current"><Input id="current" name="current" type="password" required autoComplete="current-password" className="h-11" /></Field>
            <Field label="New password" htmlFor="next" hint="At least 10 characters."><Input id="next" name="next" type="password" required minLength={10} autoComplete="new-password" className="h-11" /></Field>
          </ActionForm>
        </Card>
        <Card title="Two-factor sign-in">
          {me?.totpEnabledAt ? (
            <>
              <p>On since {fmtDateTime(me.totpEnabledAt)}. You type a code from your authenticator app after your password. {left} recovery {left === 1 ? "code" : "codes"} left.</p>
              <details className="mt-4 border-t pt-3">
                <summary className="min-h-11 cursor-pointer content-center font-semibold text-primary">New recovery codes</summary>
                <ActionForm action={newRecoveryCodesAction} submit="Make new codes" variant="outline" className="mt-2">
                  <Field label="Password" htmlFor="rc-password"><Input id="rc-password" name="password" type="password" required autoComplete="current-password" className="h-11" /></Field>
                </ActionForm>
              </details>
              <details className="mt-2 border-t pt-3">
                <summary className="min-h-11 cursor-pointer content-center font-semibold text-destructive">Turn off</summary>
                <ActionForm action={disableTwoFactorAction} submit="Turn off two-factor" variant="destructive" className="mt-2">
                  <Field label="Password" htmlFor="off-password"><Input id="off-password" name="password" type="password" required autoComplete="current-password" className="h-11" /></Field>
                </ActionForm>
              </details>
            </>
          ) : settingUp && qr && secret ? (
            <>
              <ol className="list-decimal space-y-1 pl-5">
                <li>Open Google Authenticator, Microsoft Authenticator or any authenticator app.</li>
                <li>Add an account and scan this code.</li>
                <li>Type the 6-digit code it shows.</li>
              </ol>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr} alt="QR code for your authenticator app" width={220} height={220} className="my-4 rounded-lg border" />
              <p className="text-sm text-muted-foreground">Can&apos;t scan? Enter this key: <code className="font-mono break-all text-foreground">{secret.match(/.{1,4}/g)?.join(" ")}</code></p>
              <ActionForm action={confirmTwoFactorAction} submit="Turn on" className="mt-4">
                <Field label="Code from the app" htmlFor="totp"><Input id="totp" name="code" required inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="h-11 max-w-40 font-mono tracking-widest" /></Field>
              </ActionForm>
            </>
          ) : (
            <>
              <p className="mb-4">Off. With it on, signing in also needs a code from an app on your phone, so a leaked password isn&apos;t enough.</p>
              <ActionForm action={startTwoFactorAction} submit="Set up two-factor" />
            </>
          )}
        </Card>
        <Card title={`Signed in on ${sessions.length} device${sessions.length === 1 ? "" : "s"}`} className="xl:col-span-2">
          <ul className="mb-4 divide-y">
            {sessions.map((s) => (
              <li key={s.id} className="py-2">{s.userAgent?.slice(0, 90) ?? "Unknown device"}{s.id === viewer.sessionId && <b> (this one)</b>}<span className="block text-sm text-muted-foreground">{s.ip ?? "unknown address"} · since {fmtDateTime(s.createdAt)}</span></li>
            ))}
          </ul>
          {sessions.length > 1 && <ActionForm action={endOtherSessionsAction} submit="Sign out everywhere else" variant="outline" />}
        </Card>
      </div>
    </>
  );
}
