import { VerifyForm } from "./verify-form";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Confirm your email" };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const email = (await searchParams).email ?? "";
  const { anyStudentCode } = await getSettings(db.orm.public);
  return (
    <>
      <h1>Check your email</h1>
      <p className="mt-1 mb-6 break-words text-muted-foreground">We sent a 6-digit code to <b className="text-foreground">{email}</b>. It works for 10 minutes.</p>
      {anyStudentCode && <p className="mb-6 rounded-lg border bg-muted p-3 text-sm">No email is sent yet, so enter any 6 digits as the code.</p>}
      <VerifyForm email={email} />
    </>
  );
}
