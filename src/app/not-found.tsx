import Link from "next/link";
import { Lost } from "@/components/app/lost";

export const metadata = { title: "Not found" };

// Addresses that match no page at all. Pages inside the app use the not-found next to their layout.
export default function NotFound() {
  return (
    <div className="min-h-dvh bg-background px-4">
      <header className="mx-auto max-w-5xl py-6"><Link href="/home" className="font-heading text-xl font-bold text-primary">BaseCamp</Link></header>
      <main id="content"><Lost kind="missing" /></main>
    </div>
  );
}
