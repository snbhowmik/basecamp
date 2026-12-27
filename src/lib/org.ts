import type { Orm } from "./db";

export type Unit = { id: string; parentId: string | null; kind: string; name: string; code: string; path: string; isActive: boolean; startYear: number | null; endYear: number | null; regNoPrefix: string | null; regNoRanges: string | null };
export type TreeNode = Unit & { children: TreeNode[]; depth: number };

export const KIND_LABEL: Record<string, string> = {
  INSTITUTION: "Institution", FACULTY: "Faculty", SCHOOL: "School", DEPARTMENT: "Department", PROGRAMME: "Programme",
  BATCH: "Batch", SECTION: "Section", CLUB: "Club", STUDENT_BODY: "Student body", OFFICE: "Office",
};
export const ORG_KINDS = Object.keys(KIND_LABEL) as (keyof typeof KIND_LABEL)[];

/** ids on a path, nearest first: "/a/b/c/" -> [c, b, a] */
export const ancestorIds = (path: string) => path.split("/").filter(Boolean).reverse();

export async function allUnits(orm: Orm): Promise<Unit[]> {
  return orm.OrgUnit.orderBy((u) => u.path.asc()).all();
}

export function buildTree(units: Unit[]): TreeNode[] {
  const byId = new Map<string, TreeNode>();
  const roots: TreeNode[] = [];
  for (const u of units) byId.set(u.id, { ...u, children: [], depth: ancestorIds(u.path).length - 1 });
  for (const n of byId.values()) (n.parentId && byId.get(n.parentId) ? byId.get(n.parentId)!.children : roots).push(n);
  const sort = (ns: TreeNode[]) => { ns.sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true })); ns.forEach((n) => sort(n.children)); };
  sort(roots);
  return roots;
}

/** "Section A, 2024-2028, B.Tech CSE" style label from the unit up to (not including) the department. */
export function unitLabel(units: Map<string, Unit>, id: string | null | undefined, depth = 3) {
  if (!id) return "Whole campus";
  const u = units.get(id);
  if (!u) return "Unknown unit";
  return ancestorIds(u.path).slice(0, depth).map((i) => units.get(i)).filter(Boolean).map((x) => (x!.kind === "SECTION" ? `Section ${x!.name}` : x!.kind === "BATCH" ? `Batch of ${x!.name}` : x!.name)).join(", ");
}

export const unitMap = (units: Unit[]) => new Map(units.map((u) => [u.id, u]));

/** Tree order, depth-indented, optionally limited to a scope path. */
export function unitOptions(units: Unit[], scopePath: string | null = null) {
  const out: { id: string; label: string; depth: number }[] = [];
  const walk = (ns: TreeNode[]) => ns.forEach((n) => {
    if (n.isActive && (scopePath === null || n.path.startsWith(scopePath))) out.push({ id: n.id, label: `${n.name} (${KIND_LABEL[n.kind]})`, depth: n.depth });
    walk(n.children);
  });
  walk(buildTree(units));
  return out;
}

/** A unit's name with enough context to stand alone: "Section A, Batch of 2028" or "Batch of 2028, B.Tech Cyber Security". Batches are named by graduating year. */
export function unitDisplay(unit: { kind: string; name: string } | null | undefined, parent?: { kind?: string; name: string } | null) {
  if (!unit) return "Whole campus";
  if (unit.kind === "SECTION") return `Section ${unit.name}${parent ? `, ${parent.kind === "BATCH" ? `Batch of ${parent.name}` : parent.name}` : ""}`;
  if (unit.kind === "BATCH") return `Batch of ${unit.name}${parent ? `, ${parent.name}` : ""}`;
  return unit.name;
}
/** "2023–2027" for a batch with both years. */
export const batchYears = (u: { startYear: number | null; endYear: number | null }) => (u.startYear && u.endYear ? `${u.startYear}–${u.endYear}` : null);

export const unitDisplayById = (units: Map<string, Unit>, id: string | null | undefined) => {
  const u = id ? units.get(id) : null;
  return unitDisplay(u, u?.parentId ? units.get(u.parentId) : null);
};

/** Does a scope (null = campus) include the target path? An unknown target needs campus scope. */
export const covers = (scopePath: string | null, targetPath?: string | null) =>
  scopePath === null || (targetPath !== undefined && targetPath !== null && targetPath.startsWith(scopePath)) || targetPath === undefined;
