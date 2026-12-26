import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Field } from "@/components/app/form";
import type { FieldDef } from "@/lib/fields";
import { ACCEPT, MAX_FILES } from "@/lib/files";

export function FilesInput({ label = "Attachments (optional)" }: { label?: string }) {
  return (
    <Field label={label} htmlFor="files" hint={`Poster, invitation, certificate. PDF or images, up to ${MAX_FILES} files of 5 MB each.`}>
      <input id="files" name="files" type="file" multiple accept={ACCEPT} className="block w-full text-sm file:mr-3 file:h-10 file:rounded-lg file:border file:bg-card file:px-3 file:font-semibold" />
    </Field>
  );
}

type Values = { title?: string; details?: string; fromDate?: string | null; toDate?: string | null; fields?: Record<string, string> };

/** The request form body, shared by filing and resubmitting. */
export function RequestFields({ defs, needsDates, values = {} }: { defs: FieldDef[]; needsDates: boolean; values?: Values }) {
  return (
    <>
      <Field label="Title" htmlFor="title" hint="One line, e.g. “Smart India Hackathon, Chennai”."><Input id="title" name="title" required maxLength={200} defaultValue={values.title} className="h-11" /></Field>
      {needsDates && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="From" htmlFor="fromDate"><Input id="fromDate" name="fromDate" type="date" required defaultValue={values.fromDate ?? ""} className="h-11" /></Field>
          <Field label="To" htmlFor="toDate"><Input id="toDate" name="toDate" type="date" required defaultValue={values.toDate ?? ""} className="h-11" /></Field>
        </div>
      )}
      {defs.map((f) => {
        const id = `f_${f.key}`;
        const v = values.fields?.[f.key] ?? "";
        const label = f.required ? f.label : `${f.label} (optional)`;
        return (
          <Field key={f.key} label={label} htmlFor={id}>
            {f.type === "textarea" ? <Textarea id={id} name={id} required={f.required} defaultValue={v} />
              : f.type === "select" ? (
                <NativeSelect id={id} name={id} required={f.required} defaultValue={v} className="w-full">
                  <NativeSelectOption value="">Choose…</NativeSelectOption>
                  {f.options?.map((o) => <NativeSelectOption key={o} value={o}>{o}</NativeSelectOption>)}
                </NativeSelect>
              ) : <Input id={id} name={id} required={f.required} defaultValue={v} type={f.type === "url" ? "url" : f.type === "date" ? "date" : f.type === "number" ? "number" : "text"} className="h-11" />}
          </Field>
        );
      })}
      <Field label="Details" htmlFor="details" hint="Anything the approvers should know."><Textarea id="details" name="details" rows={5} defaultValue={values.details} /></Field>
      <FilesInput />
    </>
  );
}
