import { db } from "@/lib/db";
import { can, getViewer } from "@/lib/auth";
import { canSeeRequest } from "@/lib/requests";
import { fileBytes } from "@/lib/files";

// Files are served only to people who may see what they're attached to.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getViewer();
  if (!viewer) return new Response("Sign in first.", { status: 401 });
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found.", { status: 404 });
  const orm = db.orm.public;
  const file = await orm.Attachment.where({ id }).first();
  if (!file || file.deletedAt) return new Response("Not found.", { status: 404 });
  let allowed: boolean;
  if (file.requestId) {
    const request = await orm.Request.where({ id: file.requestId }).first();
    const steps = await orm.RequestStep.where({ requestId: file.requestId }).all();
    allowed = !!request && canSeeRequest(viewer, request, steps);
  } else {
    const owner = await orm.User.where({ id: file.ownerId }).include("orgUnit").first();
    allowed = file.ownerId === viewer.user.id || (!!owner && can(viewer, "core.people.cgpa", owner.orgUnit?.path ?? null));
  }
  if (!allowed) return new Response("Not found.", { status: 404 });
  const bytes = await fileBytes(file.id).catch(() => null);
  if (!bytes) return new Response("The file is gone.", { status: 410 });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": file.mime,
      "Content-Length": String(bytes.length),
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
      "Cache-Control": "private, no-store",
    },
  });
}
