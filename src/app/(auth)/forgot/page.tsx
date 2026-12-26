import Link from "next/link";
import { ForgotForm } from "./forgot-form";

export const metadata = { title: "Reset your password" };

export default function ForgotPage() {
  return (
    <>
      <h1>Reset your password</h1>
      <p className="mt-1 mb-6 text-muted-foreground">We&apos;ll email a code to the address on your account.</p>
      <ForgotForm />
      <p className="mt-6 border-t pt-5"><Link className="text-link" href="/login">Back to sign in</Link></p>
    </>
  );
}
