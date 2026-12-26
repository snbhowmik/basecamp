"use client";

import { Input } from "@/components/ui/input";
import { ActionForm, Field } from "@/components/app/form";
import { setupAction } from "../actions";

export function SetupForm() {
  return (
    <ActionForm action={setupAction} submit="Create administrator">
      <Field label="Your name" htmlFor="name"><Input id="name" name="name" required autoComplete="name" className="h-11" /></Field>
      <Field label="Email" htmlFor="email" hint="An SRM address also lets you sign in with its username."><Input id="email" name="email" type="email" required autoComplete="email" className="h-11" /></Field>
      <Field label="Password" htmlFor="password" hint="At least 10 characters."><Input id="password" name="password" type="password" required minLength={10} autoComplete="new-password" className="h-11" /></Field>
    </ActionForm>
  );
}
