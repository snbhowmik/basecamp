import { db } from "@/lib/db";
import { Lost } from "@/components/app/lost";
import { can, requireViewer } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { SRM_DOMAIN } from "@/lib/identity";
import { Card, PageHeader } from "@/components/app/bits";
import { ActionForm, Field } from "@/components/app/form";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { saveSettingsAction } from "./actions";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const viewer = await requireViewer();
  if (!can(viewer, "core.settings.manage")) return <Lost kind="denied" what="campus settings" />;
  const orm = db.orm.public;
  const settings = await getSettings(orm);
  const roles = await orm.Role.orderBy((r) => r.name.asc()).all();
  return (
    <>
      <PageHeader title="Settings" />
      <Card title="Student registration" className="max-w-2xl">
        <ActionForm action={saveSettingsAction} submit="Save">
          <p className="text-muted-foreground">Students register themselves with their SRM username (…@{SRM_DOMAIN}), register number and batch, and confirm with a code sent to their SRM email. Batches with a register number prefix reject numbers that don&apos;t match.</p>
          <label className="flex items-center gap-2"><input type="checkbox" name="registrationOpen" defaultChecked={settings.registrationOpen} className="size-4" /> Registration is open</label>
          <Field label="Role new students get" htmlFor="studentRoleId" hint="Given over the batch or section they pick.">
            <NativeSelect id="studentRoleId" name="studentRoleId" defaultValue={settings.studentRoleId ?? ""} className="w-full">
              <NativeSelectOption value="">None chosen</NativeSelectOption>
              {roles.map((r) => <NativeSelectOption key={r.id} value={r.id}>{r.name}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
        </ActionForm>
      </Card>
    </>
  );
}
