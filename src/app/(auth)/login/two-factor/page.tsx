import { redirect } from "next/navigation";
import { pendingTwoFactorSession } from "@/lib/auth";
import { ActionForm, Field } from "@/components/app/form";
import { Input } from "@/components/ui/input";
import { logoutAction, twoFactorAction } from "../../actions";

export const metadata = { title: "Two-factor code" };

export default async function TwoFactorPage() {
  const session = await pendingTwoFactorSession();
  if (!session) redirect("/login");
  return (
    <>
      <h1>Enter your code</h1>
      <p className="mt-1 mb-6 text-muted-foreground">Open your authenticator app and type the 6-digit code for BaseCamp. Lost your phone? Use one of your recovery codes.</p>
      <ActionForm action={twoFactorAction} submit="Sign in">
        <Field label="Code" htmlFor="code">
          <Input id="code" name="code" required autoFocus autoComplete="one-time-code" inputMode="text" maxLength={9} placeholder="123456" className="h-12 font-mono text-lg tracking-widest" />
        </Field>
      </ActionForm>
      <form action={logoutAction} className="mt-6 border-t pt-5">
        <button className="text-link">Use a different account</button>
      </form>
    </>
  );
}
