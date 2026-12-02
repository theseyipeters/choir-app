"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  CalendarDays,
  History,
  LayoutDashboard,
  Lock,
  Menu as MenuIcon,
  PhoneCall,
  ScrollText,
  Search,
  Settings,
  TriangleAlert,
  Users,
  X,
} from "lucide-react";
import { useApp } from "./app-state";
import { BrandMark } from "./brand";
import { CommandPalette, useCommandPalette } from "./command-palette";
import { ThemeSwitch, ThemeToggleButton } from "./theme";
import { Button, Card, Kbd, Spinner, cn } from "./ui";
import { fmtDate } from "@/lib/format";

const NAV = [
  { group: "", items: [{ href: "/", label: "Overview", icon: LayoutDashboard }] },
  {
    group: "Ministry",
    items: [
      { href: "/people", label: "People", icon: Users },
      { href: "/care", label: "Care Tuesday", icon: PhoneCall },
      { href: "/events", label: "Events", icon: CalendarDays },
    ],
  },
  {
    group: "Records",
    items: [
      { href: "/calls", label: "Call log", icon: ScrollText },
      { href: "/activity", label: "Activity", icon: History },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];
const isOn = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

function SideNav({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname();
  const { S } = useApp();
  const count: Record<string, number | undefined> = {
    "/people": S?.people.length,
    "/events": S?.events.length,
  };
  return (
    <nav className="flex flex-col gap-5">
      {NAV.map((g) => (
        <div key={g.group || "top"}>
          {g.group && <div className="mb-1.5 px-2.5 text-[11px] font-medium text-muted-foreground">{g.group}</div>}
          <div className="flex flex-col gap-px">
            {g.items.map(({ href, label, icon: Icon }) => {
              const on = isOn(path, href);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={onNavigate}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "relative flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors",
                    on ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                  )}
                >
                  {on && <span className="absolute top-2 bottom-2 left-0 w-0.5 rounded-full bg-maroon" />}
                  <Icon className="size-4" />
                  <span className="flex-1">{label}</span>
                  {count[href] !== undefined && <span className="text-xs tabular-nums text-muted-foreground">{count[href]}</span>}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

function ThisWeek() {
  const { S } = useApp();
  const latest = S?.sessions[0];
  if (!S || !latest) return null;
  const as = S.assignments.filter((a) => a.session_id === latest.id);
  const done = as.filter((a) => a.outcome).length;
  const pct = as.length ? Math.round((done / as.length) * 100) : 0;
  return (
    <Link href={`/care/${latest.id}`} className="block rounded-lg border p-3 transition-colors hover:bg-muted/60">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-maroon">This week</span>
        {latest.locked ? (
          <span className="flex items-center gap-1 text-muted-foreground">
            <Lock className="size-3" /> Locked
          </span>
        ) : (
          <span className="rounded bg-amber/20 px-1.5 text-[10px] font-medium text-gold-foreground dark:text-amber">Draft</span>
        )}
      </div>
      <div className="mt-1 text-sm font-medium">{fmtDate(latest.date, true)}</div>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-muted">
        <div className="h-full bg-foreground" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-1.5 text-xs text-muted-foreground tabular-nums">
        {done}/{as.length} called · {pct}%
      </div>
    </Link>
  );
}

const TABS = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/people", label: "People", icon: Users },
  { href: "/care", label: "Care", icon: PhoneCall },
  { href: "/events", label: "Events", icon: CalendarDays },
];

export function Shell({ children }: { children: ReactNode }) {
  const { S, error, reload } = useApp();
  const [more, setMore] = useState(false);
  const { open: paletteOpen, setOpen: setPalette } = useCommandPalette();
  const path = usePathname();
  useEffect(() => setMore(false), [path]);
  const name = S?.settings.choir_name || "GPC Opic Choir";

  let body: ReactNode = children;
  if (error && !S) {
    body = (
      <Card className="mx-auto mt-16 max-w-lg p-6">
        <div className="flex gap-4">
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-destructive" />
          <div>
            <h2 className="font-semibold">Couldn&apos;t load your data</h2>
            <p className="mt-1 text-sm text-muted-foreground">{error}</p>
            <Button className="mt-4" variant="outline" onClick={reload}>
              Try again
            </Button>
          </div>
        </div>
      </Card>
    );
  } else if (!S) {
    body = (
      <div className="flex h-[60vh] items-center justify-center gap-2 text-sm text-muted-foreground">
        <Spinner /> Loading…
      </div>
    );
  }

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      {/* ---------- Desktop sidebar ---------- */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r bg-card px-3 py-4 lg:flex">
        <Link href="/" className="mb-5 flex items-center gap-2.5 px-1.5">
          <BrandMark />
          <div className="min-w-0 leading-tight">
            <div className="truncate font-display text-[15px]">{name}</div>
            <div className="text-xs text-muted-foreground">GPC Opic Choir</div>
          </div>
        </Link>
        <button
          onClick={() => setPalette(true)}
          className="mb-5 flex h-9 items-center gap-2 rounded-lg border px-2.5 text-sm text-muted-foreground transition-colors hover:bg-muted/60"
        >
          <Search className="size-4" />
          <span className="flex-1 text-left">Search…</span>
          <Kbd>⌘K</Kbd>
        </button>
        <div className="flex-1 overflow-y-auto">
          <SideNav />
        </div>
        <div className="mt-4 space-y-3">
          <ThisWeek />
          <ThemeSwitch className="flex w-full" />
        </div>
      </aside>

      {/* ---------- Mobile top bar ---------- */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b bg-background px-4 lg:hidden">
        <Link href="/" className="flex min-w-0 items-center gap-2.5">
          <BrandMark className="size-8" />
          <span className="truncate font-display">{name}</span>
        </Link>
        <div className="flex gap-2">
          <ThemeToggleButton />
          <Button variant="outline" size="icon" onClick={() => setPalette(true)} aria-label="Search">
            <Search />
          </Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1200px] px-4 pt-6 pb-28 sm:px-6 lg:px-10 lg:pt-10 lg:pb-16">{body}</main>

      {/* ---------- Mobile tab bar ---------- */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
        {TABS.map(({ href, label, icon: Icon }) => {
          const on = isOn(path, href);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-medium",
                on ? "text-foreground" : "text-muted-foreground",
              )}
            >
              <Icon className={cn("size-5", on && "text-maroon")} />
              {label}
            </Link>
          );
        })}
        <button
          onClick={() => setMore(true)}
          className={cn(
            "flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-medium text-muted-foreground",
            (isOn(path, "/calls") || isOn(path, "/activity") || isOn(path, "/settings")) && "text-foreground",
          )}
        >
          <MenuIcon className="size-5" />
          More
        </button>
      </nav>

      {more && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMore(false)} />
          <div className="absolute inset-x-0 bottom-0 rounded-t-2xl border-t bg-card p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-semibold">Menu</span>
              <Button variant="ghost" size="icon-sm" onClick={() => setMore(false)} aria-label="Close menu">
                <X />
              </Button>
            </div>
            <SideNav onNavigate={() => setMore(false)} />
            <div className="mt-4 space-y-3">
              <ThisWeek />
              <ThemeSwitch className="flex w-full" withLabels />
            </div>
          </div>
        </div>
      )}

      <CommandPalette open={paletteOpen} onClose={() => setPalette(false)} />
    </div>
  );
}
