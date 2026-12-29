// Every permission in BaseCamp, declared by the module that owns it.
// The role editor draws its grid from this list, so a new action shows up there without other work.

export const MODULES = {
  core: {
    label: "Core",
    resources: {
      org: { label: "Org structure", actions: { view: "See the tree", manage: "Add, rename and close units" } },
      people: {
        label: "People",
        actions: {
          view: "Find people and see their cards",
          profile: "See full profiles: CGPA, achievements, every request",
          cgpa: "Record and verify CGPA, open CGPA windows",
          invite: "Invite staff",
          import: "Add and update students from a spreadsheet",
          manage: "Edit details, disable accounts, reset two-factor",
        },
      },
      roles: {
        label: "Roles",
        actions: { view: "See roles and who holds them", manage: "Create and edit roles", assign: "Give and take away roles" },
      },
      audit: { label: "Audit log", actions: { view: "Read the audit log" } },
      settings: { label: "Settings", actions: { manage: "Change campus settings" } },
      email: { label: "Email", actions: { manage: "Set up outgoing mail and read the outbox" } },
    },
  },
  requests: {
    label: "Requests",
    resources: {
      request: {
        label: "Requests",
        actions: {
          create: "File requests",
          view: "See every request in their part of the tree",
          manage: "Route stuck requests, withdraw any request",
        },
      },
      category: { label: "Request types and routes", actions: { manage: "Create request types and set who approves" } },
    },
  },
} as const;

type Modules = typeof MODULES;
type Res<M extends keyof Modules> = Modules[M]["resources"];
export type Permission = {
  [M in keyof Modules]: {
    [R in keyof Res<M>]: Res<M>[R] extends { actions: infer A } ? `${M & string}.${R & string}.${keyof A & string}` : never;
  }[keyof Res<M>];
}[keyof Modules];

export const ALL_PERMISSIONS = Object.entries(MODULES).flatMap(([m, mod]) =>
  Object.entries(mod.resources).flatMap(([r, res]) => Object.keys(res.actions).map((a) => `${m}.${r}.${a}` as Permission)),
);

export const isPermission = (p: string): p is Permission => (ALL_PERMISSIONS as string[]).includes(p);

/** Starting points for new roles. The admin copies one and adjusts it; nothing is created until they do. */
export const ROLE_TEMPLATES: { name: string; description: string; permissions: Permission[] }[] = [
  { name: "Student", description: "Files their own requests", permissions: ["requests.request.create"] },
  { name: "Faculty", description: "Files requests and looks people up", permissions: ["requests.request.create", "core.people.view", "core.people.import"] },
  {
    name: "Mentor",
    description: "Looks after one section",
    permissions: ["requests.request.create", "requests.request.view", "core.people.view", "core.people.profile", "core.people.cgpa", "core.people.import"],
  },
  {
    name: "HOD",
    description: "Runs a department",
    permissions: ["requests.request.create", "requests.request.view", "requests.request.manage", "core.people.view", "core.people.profile", "core.people.cgpa", "core.people.invite", "core.people.import", "core.roles.view", "core.roles.assign", "core.org.view"],
  },
  {
    name: "Dean",
    description: "Oversees a school or the whole campus",
    permissions: ["requests.request.view", "requests.request.manage", "core.people.view", "core.people.profile", "core.people.invite", "core.people.import", "core.roles.view", "core.roles.assign", "core.org.view", "core.audit.view"],
  },
  {
    name: "Campus life coordinator",
    description: "Approves non-technical events and looks after clubs and student bodies",
    permissions: ["requests.request.view", "requests.request.manage", "core.people.view", "core.org.view", "core.roles.view", "core.roles.assign"],
  },
  {
    name: "Club coordinator",
    description: "Staff in charge of one club or student body",
    permissions: ["requests.request.create", "requests.request.view", "core.people.view", "core.roles.view", "core.roles.assign"],
  },
  {
    name: "Student body member",
    description: "A student who files requests for their club or student body",
    permissions: ["requests.request.create"],
  },
  {
    name: "Office staff",
    description: "Keeps the structure, people and request types in order",
    permissions: ["core.org.view", "core.org.manage", "core.people.view", "core.people.invite", "core.people.manage", "requests.category.manage", "core.email.manage"],
  },
];

/** "core.org.manage" -> "Org structure: manage" */
export function permissionLabel(p: string) {
  const [m, r, a] = p.split(".");
  const res = (MODULES as Record<string, { resources: Record<string, { label: string }> }>)[m]?.resources[r];
  return `${res?.label ?? r}: ${a === "cgpa" ? "CGPA" : a}`;
}
