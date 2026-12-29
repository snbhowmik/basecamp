import { Lost } from "@/components/app/lost";
import { can, requireViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { allUnits, batchYears, unitMap } from "@/lib/org";
import { PageHeader } from "@/components/app/bits";
import { ImportForm } from "./import-form";

export const metadata = { title: "Import students" };

export default async function ImportPage() {
  const viewer = await requireViewer();
  if (!can(viewer, "core.people.import")) return <Lost kind="denied" what="student import" />;
  const units = await allUnits(db.orm.public);
  const byId = unitMap(units);
  const batches = units
    .filter((u) => u.kind === "BATCH" && u.isActive && can(viewer, "core.people.import", u.path))
    .map((u) => ({ id: u.id, label: `${byId.get(u.parentId ?? "")?.name ?? "?"}, Batch of ${u.name}${batchYears(u) ? ` (${batchYears(u)})` : ""}` }))
    .sort((a, b) => a.label.localeCompare(b.label, "en", { numeric: true }));
  return (
    <>
      <PageHeader title="Import students" lead="Add a batch of students from a spreadsheet, or update ones already here. Every row is checked first; nothing is saved until the whole file is clean." />
      {batches.length ? <ImportForm batches={batches} /> : <p className="text-muted-foreground">There are no batches in your part of the campus to import into.</p>}
    </>
  );
}
