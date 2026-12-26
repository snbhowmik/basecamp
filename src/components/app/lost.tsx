import Link from "next/link";
import { Compass, LockKeyhole } from "lucide-react";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getViewer } from "@/lib/auth";
import { logoutAction } from "@/app/(auth)/actions";

const button = "inline-flex h-11 items-center justify-center rounded-lg px-4 font-semibold";

/** Shown for pages that don't exist, and for pages this person's role doesn't open. */
export async function Lost({ kind, what }: { kind: "missing" | "denied"; what?: string }) {
  const viewer = await getViewer();
  if (kind === "denied" && viewer) {
    // every refused page is on record, so attempts to reach admin pages show up in the audit log
    await audit(db.orm.public, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: "access.denied", entityType: "page", entityId: what ?? null });
  }
  const Icon = kind === "missing" ? Compass : LockKeyhole;
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center py-14 text-center md:py-20">
      <span className="mb-6 flex size-16 items-center justify-center rounded-full bg-accent text-primary"><Icon className="size-8" aria-hidden /></span>
      {kind === "missing" ? (
        <>
          <p className="font-mono text-sm font-semibold text-muted-foreground">404</p>
          <h1 className="mt-1">You seem to have got lost</h1>
          <p className="mt-3 text-muted-foreground">This page doesn&apos;t exist, or it has moved. If someone sent you the link, it may be mistyped.</p>
        </>
      ) : (
        <>
          <h1>This part isn&apos;t open to you</h1>
          <p className="mt-3 text-muted-foreground">
            {viewer?.acting
              ? <>You&apos;re acting as <b className="text-foreground">{viewer.acting.roleName}, {viewer.acting.unitName}</b>, and that role doesn&apos;t include {what ?? "this page"}.</>
              : <>Your account doesn&apos;t include {what ?? "this page"}.</>}
          </p>
          {viewer && viewer.assignments.length > 1 && <p className="mt-2 text-muted-foreground">If another of your roles should, switch to it from the menu at the top.</p>}
          <p className="mt-2 text-muted-foreground">If you think you should have access, ask your HOD or the office.</p>
        </>
      )}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/home" className={`${button} bg-primary text-primary-foreground hover:bg-primary/80`}>Find what you need</Link>
        {viewer
          ? <form action={logoutAction}><button className={`${button} border border-input bg-card hover:bg-accent`}>Sign in again</button></form>
          : <Link href="/login" className={`${button} border border-input bg-card hover:bg-accent`}>Sign in</Link>}
      </div>
    </section>
  );
}
