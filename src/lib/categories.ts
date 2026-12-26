type Cat = { id: string; parentId: string | null; name: string; sortOrder: number; isActive: boolean };

/** Categories in tree order with depth. */
export function categoryOptions<C extends Cat>(cats: C[]) {
  const kids = new Map<string | null, C[]>();
  for (const c of cats) kids.set(c.parentId, [...(kids.get(c.parentId) ?? []), c]);
  const out: { id: string; label: string; depth: number; path: string }[] = [];
  const walk = (parent: string | null, depth: number, path: string) =>
    (kids.get(parent) ?? []).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)).forEach((c) => {
      const p = path ? `${path} › ${c.name}` : c.name;
      out.push({ id: c.id, label: c.name, depth, path: p });
      walk(c.id, depth + 1, p);
    });
  walk(null, 0, "");
  return out;
}
