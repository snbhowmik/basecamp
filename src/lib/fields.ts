import { z } from "zod";

export const FIELD_TYPES = { text: "Short text", textarea: "Long text", date: "Date", number: "Number", url: "Link", select: "Choice" } as const;

export const fieldDef = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/, "Field keys use lowercase letters, digits and _"),
  label: z.string().trim().min(1).max(80),
  type: z.enum(Object.keys(FIELD_TYPES) as [keyof typeof FIELD_TYPES, ...(keyof typeof FIELD_TYPES)[]]),
  required: z.boolean(),
  options: z.array(z.string().trim().min(1).max(80)).max(50).optional(),
});
export type FieldDef = z.infer<typeof fieldDef>;
export const fieldDefs = z.array(fieldDef).max(30);

/** Check a filed request's values against its type's fields. */
export function readFieldValues(defs: FieldDef[], data: FormData) {
  const values: Record<string, string> = {};
  for (const f of defs) {
    const v = String(data.get(`f_${f.key}`) ?? "").trim();
    if (!v) { if (f.required) return { error: `Fill in “${f.label}”.` }; continue; }
    if (v.length > 4000) return { error: `“${f.label}” is too long.` };
    if (f.type === "number" && !Number.isFinite(Number(v))) return { error: `“${f.label}” must be a number.` };
    if (f.type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return { error: `“${f.label}” must be a date.` };
    if (f.type === "url" && !/^https?:\/\/\S+$/.test(v)) return { error: `“${f.label}” must be a link starting with https://.` };
    if (f.type === "select" && !f.options?.includes(v)) return { error: `Choose one of the options for “${f.label}”.` };
    values[f.key] = v;
  }
  return { values };
}
