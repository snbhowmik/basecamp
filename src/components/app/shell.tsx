"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Building2, ChevronsUpDown, FileText, GraduationCap, House, Inbox, KeyRound, LayoutGrid, LogOut, Mail, ScrollText, Settings, ShieldCheck, UserPlus, UserRound, Users, Wrench } from "lucide-react";
import { cn } from "cn";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { actAsAction } from "@/app/(app)/actions";
import { logoutAction } from "@/app/(auth)/actions";

const ICONS = { home: House, requests: Inbox, people: Users, org: Building2, roles: KeyRound, types: FileText, audit: ScrollText, settings: Settings, invite: UserPlus, mail: Mail, cgpa: GraduationCap, framework: Wrench, security: ShieldCheck } as const;
export type NavItem = { href: string; label: string; icon: keyof typeof ICONS };
export type NavSection = { label?: string; items: NavItem[] };
/** The apps this person can open, Frappe style: BaseCamp itself, and Framework for setup. */
export type AppLink = { href: string; label: string; icon: keyof typeof ICONS };

function AppSwitcher({ apps, current }: { apps: AppLink[]; current: string }) {
  if (apps.length < 2) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label="Switch app" className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-input bg-card hover:bg-accent">
        <LayoutGrid className="size-5" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-sm">Apps</DropdownMenuLabel>
          {apps.map((a) => {
            const Icon = ICONS[a.icon];
            return (
              <DropdownMenuItem key={a.href} className={cn("min-h-11", a.label === current && "font-semibold text-primary")} render={<Link href={a.href} />}>
                <Icon aria-hidden /> {a.label}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function NavLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = ICONS[item.icon];
  return (
    <Link href={item.href} aria-current={active ? "page" : undefined}
      className={cn("flex min-h-10 items-center gap-3 rounded-lg px-2.5 transition-colors", active ? "bg-card font-semibold text-primary" : "hover:bg-primary-deep hover:text-card")}>
      <Icon className="size-[1.125rem]" aria-hidden /> {item.label}
    </Link>
  );
}

function UserMenu({ me, acting, assignments }: {
  me: { id: string; name: string; sub: string; isSuperAdmin: boolean };
  acting: { id: string; label: string } | null;
  assignments: { id: string; role: string; unit: string }[];
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg border border-input bg-card px-3 text-left hover:bg-accent">
        <span className="min-w-0 truncate">
          {me.isSuperAdmin ? <b className="font-semibold">Administrator</b> : acting ? (
            <><span className="text-muted-foreground max-lg:sr-only">Acting as </span><b className="font-semibold">{acting.label}</b></>
          ) : <b className="font-semibold">{me.name}</b>}
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-76">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-sm">
            <span className="block font-semibold text-foreground">{me.name}</span>
            <span className="block text-muted-foreground">{me.sub}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        {assignments.length > 1 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuRadioGroup value={acting?.id} onValueChange={(id) => actAsAction(String(id))}>
              <DropdownMenuLabel className="text-sm">Act as</DropdownMenuLabel>
              {assignments.map((a) => (
                <DropdownMenuRadioItem key={a.id} value={a.id} closeOnClick className="min-h-11">
                  <span><b className="font-semibold">{a.role}</b><span className="block text-sm text-muted-foreground">{a.unit}</span></span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {!me.isSuperAdmin && <DropdownMenuItem className="min-h-11" render={<Link href={`/people/${me.id}`} />}><GraduationCap aria-hidden /> My profile</DropdownMenuItem>}
          <DropdownMenuItem className="min-h-11" render={<Link href="/account" />}><UserRound aria-hidden /> Account and security</DropdownMenuItem>
          <DropdownMenuItem className="min-h-11" onClick={() => logoutAction()}><LogOut aria-hidden /> Sign out</DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function Shell({ app, home, sections, apps, me, acting, assignments, children }: {
  app: string; home: string; sections: NavSection[]; apps: AppLink[]; children: ReactNode;
  me: { id: string; name: string; sub: string; isSuperAdmin: boolean };
  acting: { id: string; label: string } | null;
  assignments: { id: string; role: string; unit: string }[];
}) {
  const pathname = usePathname();
  const all = sections.flatMap((s) => s.items);
  // the longest matching link wins, so /framework/users/invite doesn't also light up /framework/users
  const activeHref = all.map((i) => i.href).filter((h) => pathname === h || pathname.startsWith(h + "/")).sort((a, b) => b.length - a.length)[0];
  const isActive = (href: string) => href === activeHref;
  const mobile = all.slice(0, 5);
  const more = all.slice(5);
  return (
    <div className={cn("min-h-dvh md:grid", apps.length > 1 ? "md:grid-cols-[5.5rem_14.5rem_minmax(0,1fr)]" : "md:grid-cols-[14.5rem_minmax(0,1fr)]")}>
      <a href="#content" className="sr-only z-50 bg-card p-3 focus:not-sr-only focus:absolute">Skip to content</a>
      {apps.length > 1 && (
        <nav aria-label="Apps" className="hidden bg-primary-deep text-on-primary [--ring-on:var(--gold)] md:block">
          <ul className="sticky top-0 space-y-2 px-2 py-6">
            {apps.map((a) => {
              const Icon = ICONS[a.icon];
              const here = a.label === app;
              return (
                <li key={a.href}>
                  <Link href={a.href} aria-current={here ? "page" : undefined} title={a.label}
                    className={cn("flex flex-col items-center gap-1 rounded-lg py-2 text-[0.75rem] transition-colors", here ? "bg-card font-semibold text-primary" : "hover:bg-primary hover:text-card")}>
                    <Icon className="size-5" aria-hidden /> {a.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
      <aside className="hidden bg-primary px-4 text-on-primary [--ring-on:var(--gold)] md:block">
        <div className="sticky top-0 py-6">
          <Link href={home} className="mx-2.5 mb-8 block text-card">
            <span className="block font-heading text-[1.25rem] leading-snug font-bold">{app}</span>
            <span className="block text-sm text-on-primary">{app === "BaseCamp" ? "SRM IST Tiruchirappalli" : "BaseCamp setup"}</span>
          </Link>
          <nav aria-label="Main">
            {sections.map((s, n) => (
              <div key={n} className={n ? "mt-6" : undefined}>
                {s.label && <p className="mx-2.5 mb-1.5 text-sm font-semibold">{s.label}</p>}
                <ul className="space-y-0.5">{s.items.map((i) => <li key={i.href}><NavLink item={i} active={isActive(i.href)} /></li>)}</ul>
              </div>
            ))}
          </nav>
        </div>
      </aside>
      <div className="min-w-0 max-md:pb-20">
        <header className="flex items-center justify-between gap-3 border-b bg-card px-4 py-2 md:px-8.5">
          <Link href={home} className="font-heading font-bold text-primary md:hidden">{app}</Link>
          <span className="max-md:hidden" />
          <div className="flex min-w-0 items-center gap-2">
            <div className="md:hidden"><AppSwitcher apps={apps} current={app} /></div>
            <UserMenu me={me} acting={acting} assignments={assignments} />
          </div>
        </header>
        <main id="content" className="mx-auto max-w-[84rem] px-4 pt-5 pb-10 md:px-8.5 md:pt-6.5">{children}</main>
      </div>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
        <ul className="grid" style={{ gridTemplateColumns: `repeat(${mobile.length + (more.length ? 1 : 0)}, minmax(0, 1fr))` }}>
          {mobile.map((i) => {
            const Icon = ICONS[i.icon];
            const active = isActive(i.href);
            return (
              <li key={i.href}>
                <Link href={i.href} aria-current={active ? "page" : undefined} className={cn("flex h-16 flex-col items-center justify-center gap-1 text-[0.8125rem]", active ? "font-bold text-primary" : "text-muted-foreground")}>
                  <span className={cn("rounded-full px-4 py-0.5", active && "bg-accent")}><Icon className="size-5" aria-hidden /></span>
                  <span className="max-w-full truncate px-1">{i.label}</span>
                </Link>
              </li>
            );
          })}
          {more.length > 0 && (
            <li>
              <DropdownMenu>
                <DropdownMenuTrigger className={cn("flex h-16 w-full flex-col items-center justify-center gap-1 text-[0.8125rem]", more.some((i) => isActive(i.href)) ? "font-bold text-primary" : "text-muted-foreground")}>
                  <span className="rounded-full px-4 py-0.5"><LayoutGrid className="size-5" aria-hidden /></span>
                  <span>More</span>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" side="top" className="w-60">
                  <DropdownMenuGroup>
                    {more.map((i) => {
                      const Icon = ICONS[i.icon];
                      return <DropdownMenuItem key={i.href} className="min-h-11" render={<Link href={i.href} />}><Icon aria-hidden /> {i.label}</DropdownMenuItem>;
                    })}
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          )}
        </ul>
      </nav>
    </div>
  );
}
