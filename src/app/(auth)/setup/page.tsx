import { connection } from "next/server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { SetupForm } from "./setup-form";

export const metadata = { title: "Set up BaseCamp" };

export default async function SetupPage() {
  await connection(); // reads the database: render per request, never at build time
  if (await db.orm.public.User.where({ isSuperAdmin: true }).first()) redirect("/login");
  return (
    <>
      <h1>Set up BaseCamp</h1>
      <p className="mt-1 mb-6 text-muted-foreground">
        Create the administrator account. It can see and change everything and is never part of an approval. Every change it makes is recorded.
      </p>
      <SetupForm />
    </>
  );
}
