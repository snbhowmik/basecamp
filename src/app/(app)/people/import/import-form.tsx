"use client";

import { startTransition, useActionState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Field } from "@/components/app/form";
import { studentImportAction } from "./actions";

const TEMPLATE = "reg_no,name,username,section\r\n";

export function ImportForm({ batches }: { batches: { id: string; label: string }[] }) {
  const [state, run, pending] = useActionState(studentImportAction, undefined);
  const form = useRef<HTMLFormElement>(null);
  const send = (intent: "check" | "import") => {
    const data = new FormData(form.current!);
    data.set("intent", intent);
    startTransition(() => run(data));
  };
  const c = state?.checked;
  const clean = c && !c.problems.length && c.create + c.update > 0;
  const download = () => {
    if (!c) return;
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const csv = "line,reg_no,problem\r\n" + c.problems.map((p) => [String(p.line), p.regNo, p.message].map(esc).join(",")).join("\r\n");
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([csv], { type: "text/csv" })), download: "import-problems.csv" });
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,28rem)_1fr]">
      <form ref={form} className="space-y-4 rounded-xl border bg-card p-5" onSubmit={(e) => { e.preventDefault(); send("check"); }}>
        <Field label="Batch" htmlFor="batchId">
          <NativeSelect id="batchId" name="batchId" required className="w-full" defaultValue="">
            <NativeSelectOption value="" disabled>Choose a batch</NativeSelectOption>
            {batches.map((b) => <NativeSelectOption key={b.id} value={b.id}>{b.label}</NativeSelectOption>)}
          </NativeSelect>
        </Field>
        <fieldset className="space-y-1.5">
          <legend className="font-medium">What to do</legend>
          <label className="flex items-center gap-2"><input type="radio" name="mode" value="create" defaultChecked className="size-4" /> Add new students</label>
          <label className="flex items-center gap-2"><input type="radio" name="mode" value="update" className="size-4" /> Update existing students, matched by register number</label>
        </fieldset>
        <Field label="CSV file" htmlFor="file" hint={<>Columns: reg_no, name, username, and optionally section. <a className="text-link" href={`data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE)}`} download="students-template.csv">Download the template</a>.</>}>
          <input id="file" name="file" type="file" accept=".csv,text/csv" required className="block w-full text-sm file:mr-3 file:rounded-md file:border file:bg-muted file:px-3 file:py-2" />
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="outline" disabled={pending}>{pending ? "Working…" : "Check file"}</Button>
          <Button type="button" disabled={pending || !clean} onClick={() => send("import")}>Import</Button>
        </div>
        {state?.error && <p role="alert" className="text-destructive">{state.error}</p>}
        {state?.ok && <p role="status" className="text-ok">{state.ok}</p>}
      </form>

      <section aria-live="polite" className="space-y-3">
        <div className="rounded-xl border bg-card p-5 text-sm">
          <h2 className="mb-2 font-semibold">How it works</h2>
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            <li>The username is the SRM one: ab1234 for ab1234@srmist.edu.in. A full SRM email works too.</li>
            <li>Leave section empty to place students by the section&apos;s register-number ranges, or in the batch if none fits.</li>
            <li>New students have no password yet. They choose “Forgot password” on the sign-in page, and a code goes to their SRM email.</li>
            <li>Change a file after checking it? Check it again; the import button only works on a clean check.</li>
          </ul>
        </div>
        {c && !state?.ok && (
          <div className="rounded-xl border bg-card p-5">
            <p className="font-semibold">
              {c.problems.length
                ? `${c.problems.length} row${c.problems.length === 1 ? "" : "s"} to fix before importing`
                : `Ready: ${c.mode === "create" ? `${c.create} new student${c.create === 1 ? "" : "s"}` : `${c.update} student${c.update === 1 ? "" : "s"} to update`}.`}
            </p>
            {c.problems.length > 0 && (
              <>
                <Button size="sm" variant="outline" className="mt-2" onClick={download}>Download the problem rows</Button>
                <table className="mt-3 w-full text-sm">
                  <thead><tr className="text-left text-muted-foreground"><th className="py-1 pr-3">Row</th><th className="py-1 pr-3">Register number</th><th className="py-1">Problem</th></tr></thead>
                  <tbody>
                    {c.problems.slice(0, 200).map((p) => (
                      <tr key={p.line} className="border-t align-top"><td className="py-1 pr-3">{p.line}</td><td className="py-1 pr-3 font-mono">{p.regNo || "—"}</td><td className="py-1">{p.message}</td></tr>
                    ))}
                  </tbody>
                </table>
                {c.problems.length > 200 && <p className="mt-2 text-sm text-muted-foreground">Showing the first 200; the download has them all.</p>}
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
