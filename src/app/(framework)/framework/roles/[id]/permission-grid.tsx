"use client";

import { useState } from "react";

type Module = { key: string; label: string; rows: { key: string; label: string; actions: { key: string; action: string; help: string }[] }[] };

/** One row per resource, one box per action, with "all" toggles per row and per module. */
export function PermissionGrid({ modules, granted, readOnly }: { modules: Module[]; granted: string[]; readOnly?: boolean }) {
  const [on, setOn] = useState(() => new Set(granted));
  const set = (keys: string[], value: boolean) => setOn((prev) => { const next = new Set(prev); keys.forEach((k) => (value ? next.add(k) : next.delete(k))); return next; });
  return (
    <div className="space-y-5">
      {modules.map((m) => {
        const keys = m.rows.flatMap((r) => r.actions.map((a) => a.key));
        const all = keys.every((k) => on.has(k));
        return (
          <fieldset key={m.key} className="rounded-lg border">
            <legend className="sr-only">{m.label}</legend>
            <div className="flex items-center justify-between gap-2 border-b bg-muted/50 px-3 py-2">
              <span className="font-heading font-bold">{m.label}</span>
              {!readOnly && (
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={all} onChange={(e) => set(keys, e.target.checked)} className="size-4" /> Everything in {m.label}</label>
              )}
            </div>
            <div className="divide-y">
              {m.rows.map((r) => {
                const rowKeys = r.actions.map((a) => a.key);
                const rowAll = rowKeys.every((k) => on.has(k));
                return (
                  <div key={r.key} className="grid grid-cols-1 gap-2 px-3 py-2.5 sm:grid-cols-[11rem_minmax(0,1fr)]">
                    <div className="flex items-start gap-2">
                      {!readOnly && <input type="checkbox" aria-label={`All of ${r.label}`} checked={rowAll} onChange={(e) => set(rowKeys, e.target.checked)} className="mt-1 size-4" />}
                      <span className="font-semibold">{r.label}</span>
                    </div>
                    <div className="flex flex-wrap gap-x-5 gap-y-2">
                      {r.actions.map((a) => (
                        <label key={a.key} className="flex items-start gap-2" title={a.help}>
                          <input type="checkbox" name="perm" value={a.key} checked={on.has(a.key)} disabled={readOnly} onChange={(e) => set([a.key], e.target.checked)} className="mt-1 size-4" />
                          <span><span className="capitalize">{a.action === "cgpa" ? "CGPA" : a.action}</span><span className="block text-sm text-muted-foreground">{a.help}</span></span>
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </fieldset>
        );
      })}
      <p className="text-sm text-muted-foreground">{on.size} permissions selected.</p>
    </div>
  );
}
