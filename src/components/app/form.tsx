"use client";

import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export type FormState = { error?: string; ok?: string; fields?: Record<string, string> } | undefined;
type Action = (state: FormState, data: FormData) => Promise<FormState>;

/** A form posting to a server action, with its error or success line under the button. */
export function ActionForm({ action, children, submit, className, variant, confirm, resetOnOk }: {
  action: Action; children?: ReactNode; submit: string; className?: string; variant?: "default" | "outline" | "destructive" | "secondary"; confirm?: string;
  /** clear the fields after a success (comments, invites); otherwise they stay as typed */
  resetOnOk?: boolean;
}) {
  const [state, run, pending] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (resetOnOk && state?.ok) ref.current?.reset(); }, [state, resetOnOk]);
  return (
    // Submitted by hand rather than through action={...}: React resets a form after its action runs, which would wipe the fields on every error.
    <form ref={ref} className={cn("space-y-3", className)} onSubmit={(e) => {
      e.preventDefault();
      if (confirm && !window.confirm(confirm)) return;
      const data = new FormData(e.currentTarget);
      startTransition(() => run(data));
    }}>
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant={variant} disabled={pending}>{pending ? "Working…" : submit}</Button>
        {state?.error && <p role="alert" className="text-destructive">{state.error}</p>}
        {state?.ok && <p role="status" className="text-ok">{state.ok}</p>}
      </div>
    </form>
  );
}

export function Field({ label, htmlFor, hint, children }: { label: string; htmlFor: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor} className="font-semibold">{label}</Label>
      {children}
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
    </div>
  );
}
