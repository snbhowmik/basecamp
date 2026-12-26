import type { ReactNode } from "react";
import { cn } from "cn";

export function PageHeader({ title, lead, actions }: { title: string; lead?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1>{title}</h1>
        {lead && <p className="mt-1 max-w-[70ch] text-muted-foreground">{lead}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ children, className, title, actions }: { children: ReactNode; className?: string; title?: string; actions?: ReactNode }) {
  return (
    <section className={cn("rounded-lg border bg-card", className)}>
      {title && (
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
          <h2 className="text-base">{title}</h2>
          {actions}
        </div>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

const TONES = {
  neutral: "bg-muted text-muted-foreground",
  wait: "bg-wait-wash text-wait",
  ok: "bg-ok-wash text-ok",
  bad: "bg-bad-wash text-bad",
  info: "bg-accent text-primary",
  gold: "bg-gold-wash text-gold-ink",
} as const;

export function Badge({ tone = "neutral", children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  return <span className={cn("inline-flex items-center rounded px-1.5 py-0.5 text-[0.8125rem] font-semibold whitespace-nowrap", TONES[tone])}>{children}</span>;
}

const STATUS: Record<string, [string, keyof typeof TONES]> = {
  PENDING: ["Pending", "wait"],
  CHANGES_REQUESTED: ["Changes asked", "gold"],
  APPROVED: ["Approved", "ok"],
  REJECTED: ["Rejected", "bad"],
  WITHDRAWN: ["Withdrawn", "neutral"],
  LOGGED: ["Logged", "info"],
  WAITING: ["Not reached", "neutral"],
  NOTIFIED: ["Informed", "info"],
  CANCELLED: ["Cancelled", "neutral"],
};
export function StatusBadge({ status }: { status: string }) {
  const [label, tone] = STATUS[status] ?? [status, "neutral"];
  return <Badge tone={tone}>{label}</Badge>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border border-dashed px-4 py-8 text-center text-muted-foreground">{children}</p>;
}

export function Table({ head, children }: { head: ReactNode[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <table className="w-full min-w-[36rem] text-[0.9375rem]">
        <thead className="border-b bg-muted/50">
          <tr>{head.map((h, i) => <th key={i} className="px-3 py-2.5 text-sm font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y">{children}</tbody>
      </table>
    </div>
  );
}

export const Td = ({ children, className }: { children?: ReactNode; className?: string }) => <td className={cn("px-3 py-2.5 align-top", className)}>{children}</td>;

export const fmtDate = (d: Date | string | null | undefined) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "";
export const fmtDateTime = (d: Date | string | null | undefined) =>
  d ? new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "";
