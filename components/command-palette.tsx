"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  CalendarDays,
  CalendarPlus,
  CornerDownLeft,
  History,
  Tag,
  LayoutDashboard,
  PhoneCall,
  ScrollText,
  Search,
  Settings,
  UserPlus,
  Users,
} from "lucide-react";
import { useApp } from "./app-state";
import { Avatar } from "./person-badges";
import { Kbd, cn } from "./ui";
import { digits, fmtDate } from "@/lib/format";

type Item = { id: string; group: string; label: string; hint?: string; icon: ReactNode; href: string; keywords?: string };

export function useCommandPalette() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target;
      const typing = t instanceof Element && t.closest("input, textarea, select, [contenteditable]");
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return { open, setOpen };
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { S } = useApp();
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      setQ("");
      setSel(0);
      setTimeout(() => input.current?.focus(), 0);
    }
    if (!open && d.open) d.close();
  }, [open]);

  const items = useMemo<Item[]>(() => {
    const base: Item[] = [
      { id: "p-dash", group: "Go to", label: "Overview", icon: <LayoutDashboard />, href: "/" },
      { id: "p-people", group: "Go to", label: "People", icon: <Users />, href: "/people" },
      { id: "p-care", group: "Go to", label: "Care Tuesday", icon: <PhoneCall />, href: "/care" },
      { id: "p-events", group: "Go to", label: "Events", icon: <CalendarDays />, href: "/events" },
      { id: "p-calls", group: "Go to", label: "Call log", icon: <ScrollText />, href: "/calls" },
      { id: "p-activity", group: "Go to", label: "Activity log", icon: <History />, href: "/activity", keywords: "history changes audit" },
      { id: "p-labels", group: "Go to", label: "Labels", icon: <Tag />, href: "/settings#labels", keywords: "tags volunteers chorister colours" },
      { id: "p-settings", group: "Go to", label: "Settings & backups", icon: <Settings />, href: "/settings" },
      { id: "a-members", group: "Actions", label: "Add new members", icon: <UserPlus />, href: "/?add=members", keywords: "new chorister volunteer person several bulk" },
      { id: "a-person", group: "Actions", label: "Add one person (full details)", icon: <UserPlus />, href: "/people?new=1", keywords: "new chorister volunteer" },
      { id: "a-week", group: "Actions", label: "Start a Care Tuesday", icon: <PhoneCall />, href: "/care#new", keywords: "new week randomize" },
      { id: "a-event", group: "Actions", label: "Create an event", icon: <CalendarPlus />, href: "/events#new", keywords: "new attendance" },
    ];
    if (!S) return base;
    return [
      ...base,
      ...S.people.map((p) => ({
        id: `person-${p.id}`,
        group: "People",
        label: p.name,
        hint: p.phone,
        icon: <Avatar name={p.name} person={p} className="size-6 text-[9px]" />,
        href: `/people?person=${p.id}`,
        keywords: `${p.short_name} ${p.roles} ${digits(p.phone)} ${p.voice_part} ${S.labels.filter((l) => p.labels?.includes(l.id)).map((l) => l.name).join(" ")}`,
      })),
      ...S.sessions.map((s) => ({
        id: `session-${s.id}`,
        group: "Care weeks",
        label: `${s.label} · ${fmtDate(s.date, true)}`,
        icon: <PhoneCall />,
        href: `/care/${s.id}`,
      })),
      ...S.events.map((e) => ({ id: `event-${e.id}`, group: "Events", label: e.name, icon: <CalendarDays />, href: `/events/${e.id}` })),
    ];
  }, [S]);

  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return items.filter((i) => i.group !== "People" && i.group !== "Care weeks").concat(items.filter((i) => i.group === "Care weeks").slice(0, 3));
    const d = digits(t);
    return items
      .filter((i) => `${i.label} ${i.keywords ?? ""}`.toLowerCase().includes(t) || (d.length > 2 && (i.keywords ?? "").includes(d)))
      .slice(0, 40);
  }, [items, q]);

  useEffect(() => setSel(0), [q]);
  useEffect(() => {
    list.current?.querySelector(`[data-idx="${sel}"]`)?.scrollIntoView({ block: "nearest" });
  }, [sel]);

  const go = (i: Item | undefined) => {
    if (!i) return;
    onClose();
    router.push(i.href);
  };

  let idx = -1;
  const groups = [...new Set(results.map((r) => r.group))];

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="mx-auto mt-[12vh] w-[calc(100%-2rem)] max-w-xl overflow-hidden rounded-xl border bg-raised p-0 text-foreground shadow-lift"
    >
      {open && (
        <div
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") (e.preventDefault(), setSel((s) => Math.min(s + 1, results.length - 1)));
            if (e.key === "ArrowUp") (e.preventDefault(), setSel((s) => Math.max(s - 1, 0)));
            if (e.key === "Enter") (e.preventDefault(), go(results[sel]));
          }}
        >
          <div className="flex items-center gap-3 border-b px-5">
            <Search className="size-5 text-muted-foreground" />
            <input
              ref={input}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search people, weeks, events or actions…"
              className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground/70"
            />
            <Kbd>esc</Kbd>
          </div>
          <div ref={list} className="max-h-[52vh] overflow-y-auto p-2">
            {results.length === 0 && <p className="px-3 py-10 text-center text-sm text-muted-foreground">No matches for “{q}”.</p>}
            {groups.map((g) => (
              <div key={g} className="mb-1">
                <div className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{g}</div>
                {results
                  .filter((r) => r.group === g)
                  .map((r) => {
                    idx++;
                    const i = idx;
                    return (
                      <button
                        key={r.id}
                        data-idx={i}
                        onMouseMove={() => setSel(i)}
                        onClick={() => go(r)}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm [&>svg]:size-4 [&>svg]:text-muted-foreground",
                          sel === i && "bg-muted [&>svg]:text-foreground",
                        )}
                      >
                        {r.icon}
                        <span className="flex-1 truncate">{r.label}</span>
                        {r.hint && <span className="font-mono text-xs text-muted-foreground">{r.hint}</span>}
                        {sel === i && <CornerDownLeft className="size-3.5 opacity-60" />}
                      </button>
                    );
                  })}
              </div>
            ))}
          </div>
          <div className="flex items-center gap-4 border-t px-5 py-2.5 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd> to move
            </span>
            <span className="flex items-center gap-1.5">
              <Kbd>↵</Kbd> to open
            </span>
            <span className="ml-auto flex items-center gap-1.5">
              <Kbd>/</Kbd> opens this anywhere
            </span>
          </div>
        </div>
      )}
    </dialog>
  );
}
