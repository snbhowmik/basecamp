import { VerifyForm } from "./verify-form";

export const metadata = { title: "Confirm your email" };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const email = (await searchParams).email ?? "";
  return (
    <>
      <h1>Check your email</h1>
      <p className="mt-1 mb-6 break-words text-muted-foreground">We sent a 6-digit code to <b className="text-foreground">{email}</b>. It works for 10 minutes.</p>
      <VerifyForm email={email} />
    </>
  );
}
