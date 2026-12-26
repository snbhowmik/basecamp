import "server-only";
import { or } from "@prisma/orm-postgres/orm-client";
import { db } from "./db";

/** Exact ID first, then ID prefix, then name. */
export async function searchPeople(q: string, limit = 50) {
  const orm = db.orm.public;
  const s = q.trim();
  if (!s) return orm.User.include("orgUnit").orderBy((u) => u.createdAt.desc()).limit(limit).all();
  const up = s.toUpperCase();
  const low = s.toLowerCase();
  const exact = await orm.User.where((u) => or(u.regNo.eq(up), u.fetId.eq(up), u.username.eq(low), u.email.eq(low))).include("orgUnit").all();
  const esc = (x: string) => x.replace(/[\\%_]/g, (c) => "\\" + c);
  const rest = await orm.User.where((u) => or(u.regNo.like(`${esc(up)}%`), u.fetId.like(`${esc(up)}%`), u.username.like(`${esc(low)}%`), u.name.ilike(`%${esc(s)}%`)))
    .include("orgUnit").orderBy((u) => u.name.asc()).limit(limit).all();
  const seen = new Set(exact.map((u) => u.id));
  return [...exact, ...rest.filter((u) => !seen.has(u.id))].slice(0, limit);
}
