import postgres from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import type { Contract } from "../../prisma/contract.d.js";
import contractJson from "../../prisma/contract.json" with { type: "json" };

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");

const connect = () =>
  postgres({ contract: contractFromJson<Contract>(contractJson), url: process.env.DATABASE_URL! });

// Next.js reloads modules in development; reuse one client so connections don't pile up.
const globalForDb = globalThis as unknown as { db?: ReturnType<typeof connect> };

export const db = globalForDb.db ?? connect();

if (process.env.NODE_ENV !== "production") globalForDb.db = db;

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type Orm = Tx["orm"]["public"];
