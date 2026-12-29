import type { Orm } from "./db";
import { normaliseRegNo, regNoProblem, srmEmail, srmUsernameOf, usernameProblem } from "./identity";
import { inRanges, parseRanges, type Range } from "./sections";

export const MAX_ROWS = 2000;
export const MAX_BYTES = 900_000; // under Next's 1 MB server-action body limit

/**
 * The upload must really be CSV text, whatever its name says: not a renamed Excel file, not binary, valid UTF-8.
 * Returns the text, or a message saying what's wrong.
 */
export function readCsvFile(name: string, bytes: Uint8Array): { text: string } | { error: string } {
  if (!bytes.length) return { error: "The file is empty." };
  if (bytes.length > MAX_BYTES) return { error: `That file is too big; split it into files of up to ${MAX_ROWS} students.` };
  if (!/\.csv$/i.test(name)) return { error: "Save the sheet as CSV (comma separated) and choose that file." };
  // xlsx and other Office files are zip archives (PK..), old .xls starts D0 CF 11 E0
  if ((bytes[0] === 0x50 && bytes[1] === 0x4b) || (bytes[0] === 0xd0 && bytes[1] === 0xcf)) return { error: "That's an Excel file renamed to .csv. In Excel use Save As → CSV UTF-8, then choose the new file." };
  if (bytes.includes(0)) return { error: "That file isn't text. Save the sheet as CSV UTF-8." };
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes) };
  } catch {
    return { error: "That file isn't saved as UTF-8. In Excel use Save As → CSV UTF-8." };
  }
}
export const COLUMNS = ["reg_no", "name", "username", "section"] as const;
const REQUIRED = ["reg_no", "name", "username"];

/** RFC 4180 CSV: quoted fields, "" inside quotes, CRLF or LF, a leading BOM from Excel. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ""));
}

/** "Register number" / "reg no" / "RegNo" -> "reg_no", and so on. */
function headerKey(h: string) {
  const k = h.trim().toLowerCase().replace(/[^a-z]/g, "");
  return ({ regno: "reg_no", registernumber: "reg_no", registerno: "reg_no", name: "name", fullname: "name", username: "username", email: "username", section: "section" } as Record<string, string>)[k] ?? null;
}

export type Mode = "create" | "update";
export type Row = { line: number; regNo: string; name: string; username: string; unitId: string; userId?: string; fromUnitId?: string | null; toBatch?: boolean };
export type Problem = { line: number; regNo: string; message: string };
export type Checked = { rows: Row[]; problems: Problem[] };

/**
 * Every check, before anything is written. Nothing is imported unless this comes back with no problems.
 * covers(path) says whether the importer may touch a student in that unit (needed in update mode).
 */
export async function checkStudents(orm: Orm, text: string, batchId: string, mode: Mode, covers: (path: string) => boolean): Promise<Checked | string> {
  const batch = await orm.OrgUnit.where({ id: batchId, kind: "BATCH" }).first();
  if (!batch || !batch.isActive) return "Choose a batch.";
  const table = parseCsv(text);
  if (!table.length) return "The file is empty.";
  const head = table[0].map(headerKey);
  const unknown = table[0].filter((h, i) => h.trim() && !head[i]);
  if (unknown.length) return `Unknown columns: ${unknown.join(", ")}. Use ${COLUMNS.join(", ")}.`;
  const missing = REQUIRED.filter((c) => !head.includes(c));
  if (missing.length) return `Missing columns: ${missing.join(", ")}. The first row must be the column names.`;
  if (table.length - 1 > MAX_ROWS) return `That's ${table.length - 1} rows; import at most ${MAX_ROWS} at a time.`;
  const col = (r: string[], k: string) => (head.indexOf(k) >= 0 ? (r[head.indexOf(k)] ?? "").trim() : "");

  const sections = await orm.OrgUnit.where({ parentId: batch.id, kind: "SECTION", isActive: true }).select("id", "name", "code", "regNoRanges").all();
  const ranged = sections.map((s) => ({ id: s.id, ranges: (s.regNoRanges ? parseRanges(s.regNoRanges) : []) as Range[] | string }));
  const byName = new Map(sections.flatMap((s) => [[s.name.toUpperCase(), s.id], [s.code.toUpperCase(), s.id]]));
  const units = new Map((await orm.OrgUnit.select("id", "path").all()).map((u) => [u.id, u.path]));

  const rows: Row[] = [], problems: Problem[] = [];
  const seenReg = new Map<string, number>(), seenUser = new Map<string, number>();
  for (let i = 1; i < table.length; i++) {
    const line = i + 1;
    const regNo = normaliseRegNo(col(table[i], "reg_no"));
    const name = col(table[i], "name").replace(/\s+/g, " ");
    const rawUser = col(table[i], "username").toLowerCase();
    const username = rawUser.includes("@") ? srmUsernameOf(rawUser) ?? rawUser : rawUser;
    const section = col(table[i], "section").toUpperCase();
    const bad = (message: string) => problems.push({ line, regNo, message });

    const regProblem = regNoProblem(regNo, batch.regNoPrefix);
    if (regProblem) { bad(regProblem); continue; }
    if (seenReg.has(regNo)) { bad(`Same register number as row ${seenReg.get(regNo)}.`); continue; }
    seenReg.set(regNo, line);
    if (!name) { bad("Name is empty."); continue; }
    if (name.length > 120) { bad("Name is longer than 120 characters."); continue; }
    if (mode === "create" || username) {
      const uProblem = username.includes("@") ? "Only SRM email addresses can be used as usernames." : usernameProblem(username);
      if (uProblem) { bad(uProblem); continue; }
      if (seenUser.has(username)) { bad(`Same username as row ${seenUser.get(username)}.`); continue; }
      seenUser.set(username, line);
    }
    let unitId: string | undefined;
    if (section) {
      unitId = byName.get(section);
      if (!unitId) { bad(`No section ${section} in this batch. Add it on the Org structure page first.`); continue; }
    } else {
      const hit = ranged.find((s) => typeof s.ranges !== "string" && inRanges(regNo, s.ranges));
      unitId = hit?.id ?? batch.id;
    }
    rows.push({ line, regNo, name, username, unitId, toBatch: unitId === batch.id });
  }

  // against the accounts already there, in chunks so a big file stays a handful of queries
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500);
    const byReg = new Map((await orm.User.where((u) => u.regNo.in(chunk.map((r) => r.regNo))).select("id", "regNo", "kind", "orgUnitId", "email").all()).map((u) => [u.regNo!, u]));
    const emails = chunk.filter((r) => r.username).map((r) => srmEmail(r.username));
    const byEmail = new Map((emails.length ? await orm.User.where((u) => u.email.in(emails)).select("id", "email", "regNo").all() : []).map((u) => [u.email, u]));
    for (const r of chunk) {
      const existing = byReg.get(r.regNo);
      const other = r.username ? byEmail.get(srmEmail(r.username)) : undefined;
      const bad = (message: string) => problems.push({ line: r.line, regNo: r.regNo, message });
      if (mode === "create") {
        if (existing) bad("Already has an account. Use “Update existing students” to change it.");
        else if (other) bad(`The username ${r.username} is already taken by another account.`);
        continue;
      }
      if (!existing) { bad("No account with this register number. Use “Add new students”."); continue; }
      if (existing.kind !== "STUDENT") { bad("This register number belongs to a staff account."); continue; }
      if (other && other.id !== existing.id) { bad(`The username ${r.username} is already taken by another account.`); continue; }
      if (existing.orgUnitId && !covers(units.get(existing.orgUnitId) ?? "")) { bad("This student is in a unit you can't import into."); continue; }
      r.userId = existing.id;
      r.fromUnitId = existing.orgUnitId;
      // no section named and no range fits: a student already in one of this batch's sections stays there
      if (r.toBatch && sections.some((s) => s.id === existing.orgUnitId)) r.unitId = existing.orgUnitId!;
    }
  }
  problems.sort((a, b) => a.line - b.line);
  return { rows, problems };
}

/** Write checked rows. New students get no password: they set one with “Forgot password”, which mails a code to their SRM address. */
export async function writeStudents(orm: Orm, rows: Row[], mode: Mode, studentRoleId: string) {
  for (const r of rows) {
    if (mode === "create") {
      const user = await orm.User.create({ name: r.name, email: srmEmail(r.username), username: r.username, kind: "STUDENT", regNo: r.regNo, orgUnitId: r.unitId });
      await orm.RoleAssignment.create({ userId: user.id, roleId: studentRoleId, orgUnitId: r.unitId });
      continue;
    }
    await orm.User.where({ id: r.userId! }).updateFirst({ name: r.name, orgUnitId: r.unitId, ...(r.username ? { username: r.username, email: srmEmail(r.username) } : {}) });
    if (r.fromUnitId && r.fromUnitId !== r.unitId) await orm.RoleAssignment.where({ userId: r.userId!, roleId: studentRoleId, orgUnitId: r.fromUnitId }).updateAll({ orgUnitId: r.unitId });
  }
}
