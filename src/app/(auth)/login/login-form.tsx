"use client";

import { Input } from "@/components/ui/input";
import { ActionForm, Field } from "@/components/app/form";
import { loginAction } from "../actions";

export function LoginForm({ mode, domain }: { mode: "username" | "email"; domain: string }) {
  return (
    <ActionForm action={loginAction} submit="Sign in" className="[&_button[type=submit]]:w-full">
      <input type="hidden" name="mode" value={mode} />
      {mode === "username" ? (
        <Field label="Username" htmlFor="identifier" hint={`For ab1234@${domain}, type ab1234.`}>
          <div className="flex items-center rounded-lg border border-input bg-card focus-within:ring-3 focus-within:ring-ring/50">
            <input id="identifier" name="identifier" required autoComplete="username" autoCapitalize="none" spellCheck={false} className="h-11 min-w-0 flex-1 rounded-l-lg bg-transparent px-3 text-base outline-none" />
            <span className="pr-3 text-muted-foreground">@{domain}</span>
          </div>
        </Field>
      ) : (
        <Field label="Email" htmlFor="identifier">
          <Input id="identifier" name="identifier" type="email" required autoComplete="email" className="h-11" />
        </Field>
      )}
      <Field label="Password" htmlFor="password">
        <Input id="password" name="password" type="password" required autoComplete="current-password" className="h-11" />
      </Field>
    </ActionForm>
  );
}
