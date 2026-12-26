"use client";

import { useState } from "react";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { ActionForm } from "@/components/app/form";
import { resendRegistrationAction, verifyRegistrationAction } from "../../actions";

export function VerifyForm({ email }: { email: string }) {
  const [code, setCode] = useState("");
  return (
    <>
      <ActionForm action={verifyRegistrationAction} submit="Create my account">
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="code" value={code} />
        <InputOTP maxLength={6} autoFocus pattern="^[0-9]+$" value={code} onChange={setCode} aria-label="6-digit code">
          <InputOTPGroup>{[0, 1, 2, 3, 4, 5].map((i) => <InputOTPSlot key={i} index={i} />)}</InputOTPGroup>
        </InputOTP>
      </ActionForm>
      <ActionForm action={resendRegistrationAction} submit="Send a new code" variant="outline" className="mt-6 border-t pt-5">
        <input type="hidden" name="email" value={email} />
      </ActionForm>
    </>
  );
}
