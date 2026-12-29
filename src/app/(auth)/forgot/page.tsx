import Link from "next/link";
import { ForgotForm } from "./forgot-form";
import { db } from "@/lib/db";
import { connection } from "next/server";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Reset your password" };

export default async function ForgotPage() {
  await connection(); // read the setting on each visit, not once at build time
  const { anyStudentCode } = await getSettings(db.orm.public);
  return (
    <>
      <h1>Reset your password</h1>
      <p className="mt-1 mb-6 text-muted-foreground">We&apos;ll email a code to the address on your account.</p>
      {anyStudentCode && <p className="mb-6 rounded-lg border bg-muted p-3 text-sm">Students: no email is sent yet, so enter any 6 digits as the code. Staff still get a real code by email.</p>}
      <ForgotForm />
      <p className="mt-6 border-t pt-5"><Link className="text-link" href="/login">Back to sign in</Link></p>
    </>
  );
}
