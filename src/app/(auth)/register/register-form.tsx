"use client";

import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ActionForm, Field } from "@/components/app/form";
import { registerAction } from "../actions";

export function RegisterForm({ options, domain }: { options: { id: string; label: string }[]; domain: string }) {
  return (
    <ActionForm action={registerAction} submit="Email me a code">
      <Field label="Full name" htmlFor="name" hint="As on your ID card."><Input id="name" name="name" required autoComplete="name" className="h-11" /></Field>
      <Field label="Register number" htmlFor="regNo" hint="For example RA2411030050042.">
        <Input id="regNo" name="regNo" required autoCapitalize="characters" spellCheck={false} className="h-11 uppercase" />
      </Field>
      <Field label="Programme and batch" htmlFor="unitId" hint="Pick your section if it's listed.">
        <NativeSelect id="unitId" name="unitId" required defaultValue="" className="w-full">
          <NativeSelectOption value="" disabled>Choose…</NativeSelectOption>
          {options.map((o) => <NativeSelectOption key={o.id} value={o.id}>{o.label}</NativeSelectOption>)}
        </NativeSelect>
      </Field>
      <Field label="SRM username" htmlFor="username" hint={`The part of your SRM email before @${domain}. You'll sign in with it.`}>
        <div className="flex items-center rounded-lg border border-input bg-card focus-within:ring-3 focus-within:ring-ring/50">
          <input id="username" name="username" required autoCapitalize="none" spellCheck={false} autoComplete="username" className="h-11 min-w-0 flex-1 rounded-l-lg bg-transparent px-3 text-base outline-none" />
          <span className="pr-3 text-muted-foreground">@{domain}</span>
        </div>
      </Field>
      <Field label="Password" htmlFor="password" hint="At least 10 characters."><Input id="password" name="password" type="password" required minLength={10} autoComplete="new-password" className="h-11" /></Field>
    </ActionForm>
  );
}
