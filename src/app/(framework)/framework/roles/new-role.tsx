"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ActionForm, Field } from "@/components/app/form";
import { createRoleAction } from "./actions";

export function NewRole({ templates }: { templates: string[] }) {
  const [open, setOpen] = useState(false);
  const [template, setTemplate] = useState("");
  return (
    <>
      <Button onClick={() => setOpen(true)}>New role</Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent>
          <SheetHeader><SheetTitle>New role</SheetTitle></SheetHeader>
          <ActionForm action={createRoleAction} submit="Create role" className="px-4 pb-6">
            <Field label="Start from" htmlFor="template" hint="A template only fills in the first set of permissions. You can change them next.">
              <NativeSelect id="template" name="template" value={template} onChange={(e) => setTemplate(e.target.value)} className="w-full">
                <NativeSelectOption value="">Nothing, an empty role</NativeSelectOption>
                {templates.map((t) => <NativeSelectOption key={t} value={t}>{t}</NativeSelectOption>)}
              </NativeSelect>
            </Field>
            <Field label="Name" htmlFor="name"><Input id="name" name="name" required key={template} defaultValue={template} className="h-11" /></Field>
            <Field label="Description" htmlFor="description"><Input id="description" name="description" className="h-11" /></Field>
          </ActionForm>
        </SheetContent>
      </Sheet>
    </>
  );
}
