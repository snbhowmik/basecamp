import { can, type Viewer } from "./auth";
import type { AppLink, NavSection } from "@/components/app/shell";

export function frameworkSections(v: Viewer): NavSection[] {
  const people = [
    ...(can(v, "core.people.manage") || can(v, "core.people.invite") ? [{ href: "/framework/users", label: "Users", icon: "people" as const }] : []),
    ...(can(v, "core.people.invite") ? [{ href: "/framework/users/invite", label: "Invites", icon: "invite" as const }] : []),
    ...(can(v, "core.roles.view") ? [{ href: "/framework/roles", label: "Roles and permissions", icon: "roles" as const }] : []),
  ];
  const structure = [
    ...(can(v, "core.org.view") || can(v, "core.org.manage") ? [{ href: "/framework/org", label: "Org structure", icon: "org" as const }] : []),
    ...(can(v, "requests.category.manage") ? [{ href: "/framework/request-types", label: "Request types", icon: "types" as const }] : []),
  ];
  const system = [
    ...(can(v, "core.email.manage") ? [{ href: "/framework/email", label: "Email", icon: "mail" as const }] : []),
    ...(can(v, "core.roles.manage") ? [{ href: "/framework/security", label: "Security", icon: "security" as const }] : []),
    ...(can(v, "core.audit.view") ? [{ href: "/framework/audit", label: "Audit log", icon: "audit" as const }] : []),
    ...(can(v, "core.settings.manage") ? [{ href: "/framework/settings", label: "Settings", icon: "settings" as const }] : []),
  ];
  return [
    { label: "People and access", items: people },
    { label: "Structure", items: structure },
    { label: "System", items: system },
  ].filter((s) => s.items.length);
}

export function basecampSections(v: Viewer): NavSection[] {
  const items: NavSection["items"] = [
    { href: "/home", label: "Home", icon: "home" },
    { href: "/requests", label: "Requests", icon: "requests" },
  ];
  if (can(v, "core.people.view")) items.push({ href: "/people", label: "People", icon: "people" });
  if (can(v, "core.people.cgpa")) items.push({ href: "/cgpa", label: "CGPA", icon: "cgpa" });
  return [{ items }];
}

export function appsFor(v: Viewer): AppLink[] {
  const apps: AppLink[] = [{ href: "/home", label: "BaseCamp", icon: "home" }];
  const first = frameworkSections(v)[0]?.items[0];
  if (first) apps.push({ href: first.href, label: "Framework", icon: "framework" });
  return apps;
}

export const shellUser = (v: Viewer) => ({
  me: { id: v.user.id, name: v.user.name, sub: v.user.regNo ?? v.user.fetId ?? v.user.email, isSuperAdmin: v.isSuperAdmin },
  acting: v.acting ? { id: v.acting.id, label: `${v.acting.roleName}, ${v.acting.unitName}` } : null,
  assignments: v.assignments.map((a) => ({ id: a.id, role: a.roleName, unit: a.unitName })),
});
