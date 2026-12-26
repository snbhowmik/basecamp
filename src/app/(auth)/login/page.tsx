import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getViewer } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { SRM_DOMAIN } from "@/lib/identity";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ with?: string }> }) {
  if (await getViewer()) redirect("/home");
  const orm = db.orm.public;
  if (!(await orm.User.where({ isSuperAdmin: true }).first())) redirect("/setup");
  const mode = (await searchParams).with === "email" ? "email" : "username";
  const { registrationOpen } = await getSettings(orm);
  return (
    <>
      <h1>Sign in</h1>
      <p className="mt-1 mb-6 text-muted-foreground">
        {mode === "username" ? <>With your SRM username, the part of your email before @{SRM_DOMAIN}.</> : "With the email address your account was made for."}
      </p>
      <LoginForm mode={mode} domain={SRM_DOMAIN} />
      <div className="mt-6 space-y-2 border-t pt-5 text-[0.9375rem]">
        <p>
          {mode === "username"
            ? <>No SRM email? <Link className="text-link" href="/login?with=email">Sign in with another email</Link></>
            : <>Have an SRM username? <Link className="text-link" href="/login">Sign in with it</Link></>}
        </p>
        <p><Link className="text-link" href="/forgot">Forgot your password?</Link></p>
        {registrationOpen && <p>New student? <Link className="text-link" href="/register">Register</Link></p>}
      </div>
    </>
  );
}
