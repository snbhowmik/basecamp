import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

/** Org units as an indented list. Options come from unitOptions() on the server. */
export function UnitSelect({ id, name, options, defaultValue, required, placeholder = "Choose a unit…" }: {
  id: string; name: string; options: { id: string; label: string; depth: number }[]; defaultValue?: string; required?: boolean; placeholder?: string;
}) {
  return (
    <NativeSelect id={id} name={name} required={required} defaultValue={defaultValue ?? ""} className="w-full">
      <NativeSelectOption value="" disabled={required}>{placeholder}</NativeSelectOption>
      {options.map((o) => <NativeSelectOption key={o.id} value={o.id}>{"\u2003".repeat(o.depth) + o.label}</NativeSelectOption>)}
    </NativeSelect>
  );
}
