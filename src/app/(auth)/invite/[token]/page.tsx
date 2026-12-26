import Link from "next/link";
import { db } from "@/lib/db";
import { sha256 } from "@/lib/password";
import { srmUsernameOf } from "@/lib/identity";
import { AcceptForm } from "./accept-form";

export const metadata = { title: "Accept invite" };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await db.orm.public.Invite.where({ tokenHash: sha256(token) }).first();
  if (!invite || invite.acceptedAt || invite.revokedAt || invite.expiresAt < new Date())
    return (
      <>
        <h1>This link has expired</h1>
        <p className="mt-2 text-muted-foreground">It was already used, withdrawn, or is more than 7 days old. Ask whoever invited you to send a new one.</p>
        <p className="mt-6"><Link className="text-link" href="/login">Go to sign in</Link></p>
      </>
    );
  const username = srmUsernameOf(invite.email);
  return (
    <>
      <h1>Welcome, {invite.name}</h1>
      <p className="mt-1 mb-6 text-muted-foreground">
        Choose a password for <b className="text-foreground">{invite.email}</b>.{" "}
        {username ? <>You&apos;ll sign in with the username <b className="text-foreground">{username}</b>.</> : <>You&apos;ll sign in with this email address.</>}
      </p>
      <AcceptForm token={token} />
    </>
  );
}
