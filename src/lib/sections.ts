import type { Orm } from "./db";

export type Range = { from: string; to: string };
const REG = /^[A-Z]+\d+$/;

/** "RA2411030050001-RA2411030050060, RA2411030050075" -> ranges, like a printer's page list. A string is an error message. */
export function parseRanges(text: string): Range[] | string {
  const out: Range[] = [];
  for (const raw of text.toUpperCase().replace(/\s+/g, "").split(/[,;]/).filter(Boolean)) {
    const [from, to = from, extra] = raw.split("-");
    if (extra !== undefined || !REG.test(from) || !REG.test(to)) return `"${raw}" isn't a register number or a range like RA2411030050001-RA2411030050060.`;
    if (from.length !== to.length || from.replace(/\d+$/, "") !== to.replace(/\d+$/, "")) return `${from} and ${to} aren't the same kind of register number.`;
    if (from > to) return `${from}-${to} runs backwards.`;
    out.push({ from, to });
  }
  return out;
}

/** Same length and letters, so plain string order is number order. */
export const inRanges = (regNo: string, ranges: Range[]) => ranges.some((r) => regNo.length === r.from.length && regNo >= r.from && regNo <= r.to);

export const overlaps = (a: Range[], b: Range[]) => a.some((x) => b.some((y) => x.from.length === y.from.length && x.from <= y.to && y.from <= x.to));

const rangesOf = (s: { regNoRanges: string | null }) => {
  const r = s.regNoRanges ? parseRanges(s.regNoRanges) : [];
  return typeof r === "string" ? [] : r;
};

/** The section of this batch whose ranges hold the register number, if any. */
export async function sectionFor(orm: Orm, batchId: string, regNo: string) {
  const sections = await orm.OrgUnit.where({ parentId: batchId, kind: "SECTION", isActive: true }).select("id", "regNoRanges").all();
  return sections.find((s) => inRanges(regNo, rangesOf(s)))?.id ?? null;
}

/**
 * Put every student of a batch where the section ranges say. Students matching no range stay put,
 * unless they sit in a ranged section that no longer holds them: those go back to the batch.
 * Their student role moves with them, so requests route to the new section's mentor.
 */
export async function placeStudents(orm: Orm, batchId: string, studentRoleId: string | null) {
  const sections = await orm.OrgUnit.where({ parentId: batchId, kind: "SECTION" }).select("id", "regNoRanges", "isActive").all();
  const ranged = sections.filter((s) => s.isActive && s.regNoRanges).map((s) => ({ id: s.id, ranges: rangesOf(s) }));
  const rangedIds = new Set(sections.filter((s) => s.regNoRanges).map((s) => s.id));
  const students = await orm.User.where((u) => u.orgUnitId.in([batchId, ...sections.map((s) => s.id)])).select("id", "regNo", "orgUnitId", "kind").all();
  let moved = 0;
  for (const s of students) {
    if (s.kind !== "STUDENT" || !s.regNo || !s.orgUnitId) continue;
    const target = ranged.find((r) => inRanges(s.regNo!, r.ranges))?.id ?? (rangedIds.has(s.orgUnitId) ? batchId : s.orgUnitId);
    if (target === s.orgUnitId) continue;
    await orm.User.where({ id: s.id }).updateFirst({ orgUnitId: target });
    if (studentRoleId) await orm.RoleAssignment.where({ userId: s.id, roleId: studentRoleId, orgUnitId: s.orgUnitId }).updateAll({ orgUnitId: target });
    moved++;
  }
  return moved;
}
