"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { ActionForm, Field } from "@/components/app/form";
import { forgotAction, resetAction } from "../actions";

export function ForgotForm() {
  const [sent, send, pending] = useActionState(forgotAction, undefined);
  const [identifier, setIdentifier] = useState("");
  const [code, setCode] = useState("");
  if (!sent?.ok)
    return (
      <form action={send} className="space-y-3">
        <Field label="Username or email" htmlFor="identifier">
          <Input id="identifier" name="identifier" required value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoCapitalize="none" className="h-11" />
        </Field>
        <Button type="submit" disabled={pending}>{pending ? "Sending…" : "Email me a code"}</Button>
        {sent?.error && <p role="alert" className="text-destructive">{sent.error}</p>}
      </form>
    );
  return (
    <ActionForm action={resetAction} submit="Set new password">
      <p role="status" className="text-ok">{sent.ok}</p>
      <input type="hidden" name="identifier" value={identifier} />
      <input type="hidden" name="code" value={code} />
      <Field label="6-digit code" htmlFor="code-input">
        <InputOTP id="code-input" maxLength={6} pattern="^[0-9]+$" value={code} onChange={setCode}>
          <InputOTPGroup>{[0, 1, 2, 3, 4, 5].map((i) => <InputOTPSlot key={i} index={i} />)}</InputOTPGroup>
        </InputOTP>
      </Field>
      <Field label="New password" htmlFor="password" hint="At least 10 characters."><Input id="password" name="password" type="password" required minLength={10} autoComplete="new-password" className="h-11" /></Field>
    </ActionForm>
  );
}
