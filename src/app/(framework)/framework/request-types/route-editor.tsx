"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ActionForm, type FormState } from "@/components/app/form";

type Step = { roleId: string; participation: "APPROVE" | "NOTIFY" };

export function RouteEditor({ action, steps: initial, roles }: { action: (s: FormState, d: FormData) => Promise<FormState>; steps: Step[]; roles: { id: string; name: string }[] }) {
  const [steps, setSteps] = useState<Step[]>(initial);
  const set = (i: number, patch: Partial<Step>) => setSteps((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: number) => setSteps((s) => { const t = [...s]; const j = i + d; if (j < 0 || j >= t.length) return t; [t[i], t[j]] = [t[j], t[i]]; return t; });
  return (
    <ActionForm action={action} submit="Save route">
      <p className="text-muted-foreground">
        Each stop names a role. When a request gets there, BaseCamp finds who holds that role nearest the person who filed it: their section, then batch, programme, department, and up.
        Stops set to <b>inform</b> see the request but don&apos;t hold it up.
      </p>
      <ol className="space-y-2">
        {steps.map((s, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-2">
            <span className="figures w-6 text-center text-muted-foreground">{i + 1}</span>
            <NativeSelect name="roleId" value={s.roleId} onChange={(e) => set(i, { roleId: e.target.value })} aria-label={`Role at stop ${i + 1}`} className="min-w-48 flex-1">
              <NativeSelectOption value="" disabled>Choose a role…</NativeSelectOption>
              {roles.map((r) => <NativeSelectOption key={r.id} value={r.id}>{r.name}</NativeSelectOption>)}
            </NativeSelect>
            <NativeSelect name="participation" value={s.participation} onChange={(e) => set(i, { participation: e.target.value as Step["participation"] })} aria-label={`What stop ${i + 1} does`}>
              <NativeSelectOption value="APPROVE">Approves</NativeSelectOption>
              <NativeSelectOption value="NOTIFY">Is informed</NativeSelectOption>
            </NativeSelect>
            <Button type="button" size="icon-sm" variant="ghost" aria-label="Move up" onClick={() => move(i, -1)}><ArrowUp /></Button>
            <Button type="button" size="icon-sm" variant="ghost" aria-label="Move down" onClick={() => move(i, 1)}><ArrowDown /></Button>
            <Button type="button" size="icon-sm" variant="ghost" aria-label="Remove stop" onClick={() => setSteps((x) => x.filter((_, j) => j !== i))}><Trash2 /></Button>
          </li>
        ))}
      </ol>
      {steps.length === 0 && <p className="rounded-lg border border-dashed px-3 py-3 text-muted-foreground">No stops: requests of this type are approved the moment they&apos;re filed (or recorded, for record-only types).</p>}
      <Button type="button" variant="outline" onClick={() => setSteps((s) => [...s, { roleId: "", participation: "APPROVE" }])}><Plus /> Add stop</Button>
    </ActionForm>
  );
}
