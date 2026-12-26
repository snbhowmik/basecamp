import { redirect } from "next/navigation";
import { requireViewer } from "@/lib/auth";
import { frameworkSections } from "@/lib/nav";

export default async function FrameworkIndex() {
  const first = frameworkSections(await requireViewer())[0]?.items[0];
  redirect(first?.href ?? "/home");
}
