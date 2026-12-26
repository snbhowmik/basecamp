"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ActionForm, Field, type FormState } from "@/components/app/form";
import { KIND_LABEL, ORG_KINDS } from "@/lib/org";

type Unit = { kind: string; name: string; code: string; startYear: number | null; endYear: number | null; regNoPrefix: string | null; isActive: boolean };

export function UnitForm({ label, title, action, unit, defaultKind, primary }: {
  label: string; title: string; action: (s: FormState, d: FormData) => Promise<FormState>; unit?: Unit; defaultKind?: string; primary?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState(unit?.kind ?? defaultKind ?? "DEPARTMENT");
  return (
    <>
      <Button size="sm" variant={primary ? "default" : "outline"} onClick={() => setOpen(true)}>{label}</Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader><SheetTitle>{title}</SheetTitle></SheetHeader>
          <ActionForm action={action} submit={unit ? "Save" : "Add"} className="px-4 pb-6">
            <Field label="Kind" htmlFor="kind">
              <NativeSelect id="kind" name="kind" value={kind} onChange={(e) => setKind(e.target.value)} className="w-full">
                {ORG_KINDS.map((k) => <NativeSelectOption key={k} value={k}>{KIND_LABEL[k]}</NativeSelectOption>)}
              </NativeSelect>
            </Field>
            {kind !== "BATCH" && (
              <>
                <Field label="Name" htmlFor="name" hint={kind === "SECTION" ? "For example A." : undefined}>
                  <Input id="name" name="name" required defaultValue={unit?.name} className="h-11" />
                </Field>
                <Field label="Code" htmlFor="code" hint="Short and unique among its siblings, like CSE.">
                  <Input id="code" name="code" required defaultValue={unit?.code} className="h-11 uppercase" />
                </Field>
              </>
            )}
            {kind === "BATCH" && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Joining year" htmlFor="startYear"><Input id="startYear" name="startYear" inputMode="numeric" defaultValue={unit?.startYear ?? ""} className="h-11" /></Field>
                  <Field label="Graduating year" htmlFor="endYear" hint="The batch is named after this, e.g. Batch of 2028."><Input id="endYear" name="endYear" inputMode="numeric" defaultValue={unit?.endYear ?? ""} className="h-11" /></Field>
                </div>
                <Field label="Register number prefix" htmlFor="regNoPrefix" hint="Students registering into this batch must have a number starting with this, e.g. RA2411030050. Leave empty to accept any.">
                  <Input id="regNoPrefix" name="regNoPrefix" defaultValue={unit?.regNoPrefix ?? ""} className="h-11 uppercase" />
                </Field>
              </>
            )}
            {unit && (
              <label className="flex items-center gap-2"><input type="checkbox" name="isActive" defaultChecked={unit.isActive} className="size-4" /> Active</label>
            )}
          </ActionForm>
        </SheetContent>
      </Sheet>
    </>
  );
}
