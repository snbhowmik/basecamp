import Link from "next/link";
import { notFound } from "next/navigation";
import { db, type Orm } from "@/lib/db";
import { can, requireViewer, type Viewer } from "@/lib/auth";
import { allUnits, unitLabel, unitMap } from "@/lib/org";
import { canSeeRequest } from "@/lib/requests";
import { canSeeProfile, cgpaEditor, cgpaText, odCounts } from "@/lib/profile";
import { ACCEPT } from "@/lib/files";
import { requestCode } from "@/lib/workflow";
import { Badge, Card, Empty, fmtDate, fmtDateTime, PageHeader, StatusBadge, Table, Td } from "@/components/app/bits";
import { ActionForm, Field } from "@/components/app/form";
import { Input } from "@/components/ui/input";
import { saveCgpaAction, verifyCgpaAction } from "../actions";

export const metadata = { title: "Profile" };

/** Tier 1 for anyone who shares a request with them: their requests the viewer can see, or the viewer's requests they acted on. */
async function sharesARequest(orm: Orm, viewer: Viewer, personId: string) {
  const acted = await orm.RequestStep.where({ actedById: personId }).include("request").limit(200).all();
  if (acted.some((s) => s.request?.applicantId === viewer.user.id)) return true;
  const theirs = await orm.Request.where({ applicantId: personId }).include("steps").orderBy((r) => r.createdAt.desc()).limit(50).all();
  return theirs.some((r) => canSeeRequest(viewer, r, r.steps));
}

export default async function ProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const orm = db.orm.public;
  const person = await orm.User.where({ id }).include("orgUnit").first();
  if (!person) notFound();
  const unitPath = person.orgUnit?.path ?? null;
  const self = person.id === viewer.user.id;
  if (!self && !can(viewer, "core.people.view") && !(await sharesARequest(orm, viewer, id))) notFound();
  const full = canSeeProfile(viewer, { id, unitPath });
  const byId = unitMap(await allUnits(orm));
  const student = person.kind === "STUDENT";
  const od = student ? await odCounts(orm, id) : null;
  const may = full ? await cgpaEditor(orm, viewer, { ...person, unitPath }) : null;
  const verifier = person.cgpaVerifiedById ? await orm.User.where({ id: person.cgpaVerifiedById }).select("name").first() : null;
  const requests = full ? await orm.Request.where({ applicantId: id }).include("category").orderBy((r) => r.createdAt.desc()).limit(100).all() : [];
  const achievements = requests.filter((r) => r.category?.kind === "LOG");
  const ids = [person.regNo, person.fetId, person.designation].filter(Boolean).join(" · ");
  return (
    <>
      <PageHeader
        title={person.name}
        lead={<>{ids}{ids ? " · " : ""}{unitLabel(byId, person.orgUnitId, 4)}</>}
        actions={<span className="flex flex-wrap items-center gap-2">
          <Badge tone={student ? "info" : "gold"}>{student ? "Student" : "Staff"}</Badge>
          {(can(viewer, "core.people.manage") || can(viewer, "core.roles.assign")) && <Link className="text-link" href={`/framework/users/${id}`}>Manage account</Link>}
        </span>}
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {od && (
          <Card title="On duty, approved">
            <dl className="grid grid-cols-2 gap-3">
              {([["Technical", od.tech], ["Non-technical", od.nonTech]] as const).map(([label, n]) => (
                <div key={label} className="rounded-lg border p-3">
                  <dt className="text-sm text-muted-foreground">{label}</dt>
                  <dd className="font-heading text-2xl font-bold">{n.days} <span className="text-base font-normal">{n.days === 1 ? "day" : "days"}</span></dd>
                  <dd className="text-sm text-muted-foreground">{n.requests} {n.requests === 1 ? "request" : "requests"}</dd>
                </div>
              ))}
            </dl>
          </Card>
        )}

        {student && full && (
          <Card title="CGPA">
            {person.cgpaX100 === null ? <p className="text-muted-foreground">Not recorded yet.</p> : (
              <div>
                <p className="font-heading text-3xl font-bold">{cgpaText(person.cgpaX100)}</p>
                {person.cgpaVerifiedAt
                  ? <p className="mt-1 flex flex-wrap items-center gap-2"><Badge tone="ok">Verified</Badge><span className="text-sm text-muted-foreground">by {verifier?.name ?? "staff"}, {fmtDate(person.cgpaVerifiedAt)}</span></p>
                  : <p className="mt-1 flex flex-wrap items-center gap-2"><Badge tone="wait">Self-reported, not checked</Badge><span className="text-sm text-muted-foreground">updated {fmtDateTime(person.cgpaUpdatedAt)}</span></p>}
                {person.cgpaProofId && (self || may?.staff) && <p className="mt-2"><a className="text-link" href={`/files/${person.cgpaProofId}`} target="_blank" rel="noreferrer">See the proof</a></p>}
              </div>
            )}
            {may?.staff && person.cgpaX100 !== null && !person.cgpaVerifiedAt && (
              <ActionForm action={verifyCgpaAction.bind(null, id)} submit="Verify and lock" className="mt-4" confirm={`Verify ${person.name}'s CGPA of ${cgpaText(person.cgpaX100)}? They can't change it afterwards.`} />
            )}
            {may && (may.self || may.staff) ? (
              <details className="mt-4 border-t pt-4" open={may.self && person.cgpaX100 === null}>
                <summary className="min-h-11 cursor-pointer content-center font-semibold text-primary">{person.cgpaX100 === null ? "Enter CGPA" : "Change CGPA"}</summary>
                {may.self && may.window && <p className="mt-1 text-sm text-muted-foreground">{may.window.label}: open until {fmtDateTime(may.window.closesAt)}.</p>}
                <ActionForm action={saveCgpaAction.bind(null, id)} submit="Save" className="mt-3">
                  <Field label="CGPA" htmlFor="cgpa"><Input id="cgpa" name="cgpa" inputMode="decimal" required defaultValue={cgpaText(person.cgpaX100) ?? ""} placeholder="8.56" className="h-11 max-w-40" /></Field>
                  <Field label={may.self ? "Screenshot of your results" : "Proof (optional)"} htmlFor="proof" hint="PDF, PNG, JPEG or WebP, up to 5 MB.">
                    <input id="proof" name="proof" type="file" accept={ACCEPT} className="block w-full text-sm file:mr-3 file:h-10 file:rounded-lg file:border file:bg-card file:px-3 file:font-semibold" />
                  </Field>
                </ActionForm>
              </details>
            ) : self && !person.cgpaVerifiedAt ? <p className="mt-3 text-sm text-muted-foreground">CGPA entry opens after results. You&apos;ll be able to enter it here then.</p> : null}
          </Card>
        )}

        {full && student && (
          <Card title="Achievements" className="lg:col-span-2">
            {achievements.length ? (
              <ul className="divide-y">{achievements.map((r) => <li key={r.id} className="py-2"><Link className="text-link" href={`/requests/${r.number}`}>{r.title}</Link> <span className="text-sm text-muted-foreground">{r.category?.name} · {fmtDate(r.createdAt)}</span></li>)}</ul>
            ) : <Empty>Nothing recorded yet.</Empty>}
          </Card>
        )}

        {full && (
          <Card title="Requests" className="lg:col-span-2">
            {requests.length ? (
              <Table head={["Request", "Type", "Filed", "Status"]}>
                {requests.map((r) => (
                  <tr key={r.id}>
                    <Td><Link className="text-link" href={`/requests/${r.number}`}>{requestCode(r.number)}</Link><span className="block">{r.title}</span></Td>
                    <Td>{r.category?.name}</Td>
                    <Td className="whitespace-nowrap">{fmtDate(r.createdAt)}</Td>
                    <Td><StatusBadge status={r.status} /></Td>
                  </tr>
                ))}
              </Table>
            ) : <Empty>No requests.</Empty>}
          </Card>
        )}
        {!full && <p className="text-sm text-muted-foreground lg:col-span-2">CGPA and the full request history are visible only to them and to the staff who look after them.</p>}
      </div>
    </>
  );
}
