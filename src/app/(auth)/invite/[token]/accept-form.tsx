"use client";

import { Input } from "@/components/ui/input";
import { ActionForm, Field } from "@/components/app/form";
import { acceptInviteAction } from "../../actions";

export function AcceptForm({ token }: { token: string }) {
  return (
    <ActionForm action={acceptInviteAction.bind(null, token)} submit="Create my account">
      <Field label="Password" htmlFor="password" hint="At least 10 characters."><Input id="password" name="password" type="password" required minLength={10} autoComplete="new-password" className="h-11" /></Field>
    </ActionForm>
  );
}
