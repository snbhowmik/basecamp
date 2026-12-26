import { connection } from "next/server";
import Link from "next/link";
import { db } from "@/lib/db";
import { allUnits, unitMap } from "@/lib/org";
import { getSettings } from "@/lib/settings";
import { SRM_DOMAIN } from "@/lib/identity";
import { RegisterForm } from "./register-form";

export const metadata = { title: "Register" };

export default async function RegisterPage() {
  await connection(); // reads the database: render per request, never at build time
  const orm = db.orm.public;
  const settings = await getSettings(orm);
  if (!settings.registrationOpen || !settings.studentRoleId)
    return (
      <>
        <h1>Registration is closed</h1>
        <p className="mt-2 text-muted-foreground">Student registration is not open right now. Ask your mentor when it opens.</p>
        <p className="mt-6"><Link className="text-link" href="/login">Back to sign in</Link></p>
      </>
    );
  const units = (await allUnits(orm)).filter((u) => u.isActive);
  const byId = unitMap(units);
  // batches, and sections under them, labelled with their programme
  const options = units
    .filter((u) => u.kind === "BATCH" || u.kind === "SECTION")
    .map((u) => {
      const batch = u.kind === "SECTION" ? byId.get(u.parentId ?? "") : u;
      const programme = batch ? byId.get(batch.parentId ?? "") : undefined;
      return { id: u.id, label: [programme?.name, batch?.name, u.kind === "SECTION" ? `Section ${u.name}` : null].filter(Boolean).join(" · ") };
    })
    .sort((a, b) => a.label.localeCompare(b.label, "en", { numeric: true }));
  return (
    <>
      <h1>Register</h1>
      <p className="mt-1 mb-6 text-muted-foreground">For students. We&apos;ll email a code to your SRM address to confirm it&apos;s yours.</p>
      <RegisterForm options={options} domain={SRM_DOMAIN} />
      <p className="mt-6 border-t pt-5">Have an account? <Link className="text-link" href="/login">Sign in</Link></p>
    </>
  );
}
