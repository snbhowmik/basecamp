"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ActionForm, Field, type FormState } from "@/components/app/form";
import { FIELD_TYPES, type FieldDef } from "@/lib/fields";

type Category = { name: string; description: string; kind: string; classification: string; needsDates: boolean; filesDaysDeclined: number; filesDaysApproved: number | null; isActive: boolean; sortOrder: number; parentId: string | null; fields: FieldDef[] };

const move = <T,>(xs: T[], i: number, d: number) => { const ys = [...xs]; const j = i + d; if (j < 0 || j >= ys.length) return ys; [ys[i], ys[j]] = [ys[j], ys[i]]; return ys; };

export function CategoryForm({ action, category, parents, submit }: { action: (s: FormState, d: FormData) => Promise<FormState>; category?: Category; parents: { id: string; label: string }[]; submit: string }) {
  const [fields, setFields] = useState<FieldDef[]>(category?.fields ?? []);
  const update = (i: number, patch: Partial<FieldDef>) => setFields((fs) => fs.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  return (
    <ActionForm action={action} submit={submit}>
      <input type="hidden" name="fields" value={JSON.stringify(fields)} />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Field label="Name" htmlFor="name"><Input id="name" name="name" required defaultValue={category?.name} className="h-11" /></Field>
        <Field label="Sits under" htmlFor="parentId" hint="Group types, e.g. Hackathon under On Duty.">
          <NativeSelect id="parentId" name="parentId" defaultValue={category?.parentId ?? ""} className="w-full">
            <NativeSelectOption value="">Top level</NativeSelectOption>
            {parents.map((p) => <NativeSelectOption key={p.id} value={p.id}>{p.label}</NativeSelectOption>)}
          </NativeSelect>
        </Field>
      </div>
      <Field label="Description" htmlFor="description" hint="Shown to people filing it."><Textarea id="description" name="description" defaultValue={category?.description} /></Field>
      <fieldset className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold">Keep attached files</legend>
        <Field label="Days after it's rejected or withdrawn" htmlFor="filesDaysDeclined" hint="0 deletes them within the hour.">
          <Input id="filesDaysDeclined" name="filesDaysDeclined" type="number" min={0} max={3650} required defaultValue={category?.filesDaysDeclined ?? 3} className="h-11" />
        </Field>
        <Field label="Days after it's approved" htmlFor="filesDaysApproved" hint="Counted from the last OD day when it asks for dates. Leave empty to keep them for good (certificates).">
          <Input id="filesDaysApproved" name="filesDaysApproved" type="number" min={0} max={3650} defaultValue={category ? (category.filesDaysApproved ?? "") : 7} className="h-11" />
        </Field>
      </fieldset>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Field label="Kind" htmlFor="kind">
          <NativeSelect id="kind" name="kind" defaultValue={category?.kind ?? "DECISION"} className="w-full">
            <NativeSelectOption value="DECISION">Needs approval</NativeSelectOption>
            <NativeSelectOption value="LOG">Record only</NativeSelectOption>
          </NativeSelect>
        </Field>
        <Field label="Counts as" htmlFor="classification">
          <NativeSelect id="classification" name="classification" defaultValue={category?.classification ?? "OTHER"} className="w-full">
            <NativeSelectOption value="TECH">Technical</NativeSelectOption>
            <NativeSelectOption value="NON_TECH">Non-technical</NativeSelectOption>
            <NativeSelectOption value="OTHER">Neither</NativeSelectOption>
          </NativeSelect>
        </Field>
        <Field label="Order" htmlFor="sortOrder"><Input id="sortOrder" name="sortOrder" inputMode="numeric" defaultValue={category?.sortOrder ?? 0} className="h-11" /></Field>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <label className="flex items-center gap-2"><input type="checkbox" name="needsDates" defaultChecked={category?.needsDates} className="size-4" /> Asks for from and to dates (OD days)</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="isActive" defaultChecked={category?.isActive ?? true} className="size-4" /> Open for filing</label>
      </div>

      <fieldset className="rounded-lg border">
        <legend className="sr-only">Form fields</legend>
        <div className="flex items-center justify-between border-b bg-muted/50 px-3 py-2">
          <span className="font-heading font-bold">Extra form fields</span>
          <Button type="button" size="sm" variant="outline" onClick={() => setFields((fs) => [...fs, { key: `field_${fs.length + 1}`, label: "", type: "text", required: false }])}><Plus /> Add field</Button>
        </div>
        {fields.length === 0 && <p className="px-3 py-3 text-muted-foreground">Every request has a title and details. Add fields for anything else, like the event name or organiser.</p>}
        <ul className="divide-y">
          {fields.map((f, i) => (
            <li key={i} className="grid grid-cols-1 gap-2 px-3 py-3 md:grid-cols-[1fr_9rem_8rem_auto] md:items-end">
              <Field label="Label" htmlFor={`fl${i}`}><Input id={`fl${i}`} value={f.label} onChange={(e) => update(i, { label: e.target.value, key: f.key.startsWith("field_") || !f.key ? slug(e.target.value) || f.key : f.key })} className="h-10" /></Field>
              <Field label="Type" htmlFor={`ft${i}`}>
                <NativeSelect id={`ft${i}`} value={f.type} onChange={(e) => update(i, { type: e.target.value as FieldDef["type"] })} className="w-full">
                  {Object.entries(FIELD_TYPES).map(([k, v]) => <NativeSelectOption key={k} value={k}>{v}</NativeSelectOption>)}
                </NativeSelect>
              </Field>
              <label className="flex h-10 items-center gap-2"><input type="checkbox" checked={f.required} onChange={(e) => update(i, { required: e.target.checked })} className="size-4" /> Required</label>
              <span className="flex gap-1">
                <Button type="button" size="icon-sm" variant="ghost" aria-label="Move up" onClick={() => setFields((fs) => move(fs, i, -1))}><ArrowUp /></Button>
                <Button type="button" size="icon-sm" variant="ghost" aria-label="Move down" onClick={() => setFields((fs) => move(fs, i, 1))}><ArrowDown /></Button>
                <Button type="button" size="icon-sm" variant="ghost" aria-label="Remove field" onClick={() => setFields((fs) => fs.filter((_, j) => j !== i))}><Trash2 /></Button>
              </span>
              {f.type === "select" && (
                <Field label="Options, one per line" htmlFor={`fo${i}`}>
                  <Textarea id={`fo${i}`} value={(f.options ?? []).join("\n")} onChange={(e) => update(i, { options: e.target.value.split("\n").map((s) => s.trim()).filter(Boolean) })} className="md:col-span-4" />
                </Field>
              )}
            </li>
          ))}
        </ul>
      </fieldset>
    </ActionForm>
  );
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/^(\d)/, "f_$1").slice(0, 40);
