import type { Orm } from "./db";

/** Outgoing mail set in Framework > Email. The password is sealed (src/lib/secret.ts). */
export type Smtp = { host: string; port: number; secure: boolean; user: string; password: string | null; from: string };
export type Settings = { registrationOpen: boolean; studentRoleId: string | null; smtp: Smtp | null };
const DEFAULTS: Settings = { registrationOpen: false, studentRoleId: null, smtp: null };

export async function getSettings(orm: Orm): Promise<Settings> {
  const rows = await orm.Setting.all();
  const stored = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return { ...DEFAULTS, ...stored } as Settings;
}

export async function setSetting<K extends keyof Settings>(orm: Orm, key: K, value: Settings[K]) {
  await orm.Setting.upsert({ create: { key, value: value as never }, update: { value: value as never }, conflictOn: ["key"] });
}
