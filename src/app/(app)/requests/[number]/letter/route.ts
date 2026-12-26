import { db } from "@/lib/db";
import { getViewer } from "@/lib/auth";
import type { FieldDef } from "@/lib/fields";
import { allUnits, unitDisplayById, unitLabel, unitMap } from "@/lib/org";
import { canSeeRequest } from "@/lib/requests";
import { requestCode } from "@/lib/workflow";
import { fmtDate, fmtDateTime } from "@/components/app/bits";
import { odLetter } from "@/lib/letter";

export async function GET(_req: Request, { params }: { params: Promise<{ number: string }> }) {
  const viewer = await getViewer();
  if (!viewer) return new Response("Sign in first.", { status: 401 });
  const number = Number((await params).number);
  if (!Number.isInteger(number)) return new Response("Not found.", { status: 404 });
  const orm = db.orm.public;
  const request = await orm.Request.where({ number }).include("applicant").include("category").first();
  if (!request) return new Response("Not found.", { status: 404 });
  const steps = await orm.RequestStep.where({ requestId: request.id }).orderBy((s) => s.position.asc()).all();
  if (!canSeeRequest(viewer, request, steps)) return new Response("Not found.", { status: 404 });
  if (request.status !== "APPROVED" || !request.category?.needsDates || !request.fromDate || !request.toDate)
    return new Response("There's a letter only for approved On Duty requests.", { status: 409 });

  const byUnit = unitMap(await allUnits(orm));
  const approved = steps.filter((s) => s.status === "APPROVED" && s.actedById);
  const ids = approved.flatMap((s) => [s.actedById!]);
  const names = new Map((ids.length ? await orm.User.where((u) => u.id.in(ids)).select("id", "name").all() : []).map((u) => [u.id, u.name]));
  const asIds = approved.map((s) => s.actedAsId).filter((x): x is string => !!x);
  const as = new Map((asIds.length ? await orm.RoleAssignment.where((a) => a.id.in(asIds)).include("role").all() : []).map((a) => [a.id, a]));
  const values = (request.fields ?? {}) as Record<string, string>;
  const defs = (request.category.fields ?? []) as FieldDef[];
  const days = Math.round((+new Date(request.toDate) - +new Date(request.fromDate)) / 864e5) + 1;

  const bytes = await odLetter({
    code: requestCode(request.number),
    issued: fmtDate(new Date()),
    name: request.applicant?.name ?? "",
    regNo: request.applicant?.regNo ?? null,
    unit: unitLabel(byUnit, request.applicant?.orgUnitId, 4),
    title: request.title,
    category: request.category.name,
    from: fmtDate(request.fromDate), to: fmtDate(request.toDate), days,
    fields: defs.filter((f) => values[f.key]).map((f) => ({ label: f.label, value: values[f.key] })),
    approvals: approved.map((s) => {
      const a = s.actedAsId ? as.get(s.actedAsId) : null;
      return { name: names.get(s.actedById!) ?? "", role: a?.role?.name ?? "Approver", unit: a ? unitDisplayById(byUnit, a.orgUnitId) : "Forwarded", at: fmtDateTime(s.actedAt) };
    }),
    url: `${process.env.APP_URL ?? "http://localhost:3000"}/requests/${request.number}`,
  });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="OD-${requestCode(request.number)}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
