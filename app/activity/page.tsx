"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, History, PhoneCall, Search, Settings, Tag, Users } from "lucide-react";
import { api, useData } from "@/components/app-state";
import { Button, EmptyState, Input, PageHeader, Segmented, Spinner, cn } from "@/components/ui";
import type { ActivityEntry } from "@/lib/types";

type Cat = "all" | ActivityEntry["category"];
const ICON: Record<ActivityEntry["category"], typeof Users> = {
  people: Users,
  care: PhoneCall,
  events: CalendarDays,
  labels: Tag,
  settings: Settings,
};
const PAGE = 150;

function dayHeading(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yest = new Date();
  yest.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yest.toDateString()) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

export default function ActivityPage() {
  const { S } = useData();
  const [items, setItems] = useState<ActivityEntry[] | null>(null);
  const [more, setMore] = useState(false);
  const [cat, setCat] = useState<Cat>("all");
  const [q, setQ] = useState("");

  // Refresh whenever app data changes (i.e. after any action).
  useEffect(() => {
    api<ActivityEntry[]>(`/api/activity?limit=${PAGE}`)
      .then((r) => {
        setItems(r);
        setMore(r.length === PAGE);
      })
      .catch(() => setItems([]));
  }, [S]);

  const loadMore = async () => {
    const last = items?.at(-1);
    if (!last) return;
    const r = await api<ActivityEntry[]>(`/api/activity?limit=${PAGE}&before=${last.id}`);
    setItems([...(items ?? []), ...r]);
    setMore(r.length === PAGE);
  };

  const shown = useMemo(
    () => (items ?? []).filter((a) => (cat === "all" || a.category === cat) && (!q || a.text.toLowerCase().includes(q.toLowerCase()))),
    [items, cat, q],
  );
  const days = [...new Set(shown.map((a) => new Date(a.at).toDateString()))];

  return (
    <>
      <PageHeader eyebrow="Records" title="Activity" description="Everything that's been changed in the app, newest first." />

      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center">
        <div className="md:w-80">
          <Input icon={<Search />} placeholder="Search activity" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Segmented
          value={cat}
          onChange={setCat}
          options={[
            { value: "all", label: "All" },
            { value: "people", label: "People" },
            { value: "care", label: "Care calls" },
            { value: "events", label: "Events" },
            { value: "labels", label: "Labels" },
            { value: "settings", label: "Settings" },
          ]}
        />
      </div>

      {items === null ? (
        <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
          <Spinner /> Loading…
        </div>
      ) : shown.length === 0 ? (
        <EmptyState
          icon={<History />}
          title={items.length ? "Nothing matches" : "No activity yet"}
          description={items.length ? "Try a different search or filter." : "Changes you make from now on (adding people, logging calls, ticking attendance…) will show up here."}
        />
      ) : (
        <div className="space-y-8">
          {days.map((d) => {
            const list = shown.filter((a) => new Date(a.at).toDateString() === d);
            return (
              <section key={d}>
                <h2 className="mb-2 text-sm font-semibold">{dayHeading(list[0].at)}</h2>
                <ol className="divide-y rounded-xl border bg-card">
                  {list.map((a) => {
                    const Icon = ICON[a.category] ?? History;
                    return (
                      <li key={a.id} className="flex items-start gap-3 px-4 py-3">
                        <span
                          className={cn(
                            "mt-0.5 grid size-7 shrink-0 place-items-center rounded-md border text-muted-foreground [&_svg]:size-3.5",
                            a.category === "care" && "text-maroon",
                            a.category === "events" && "text-gold-foreground dark:text-amber",
                          )}
                        >
                          <Icon />
                        </span>
                        <span className="min-w-0 flex-1 text-sm">{a.text}</span>
                        <time className="shrink-0 font-mono text-xs text-muted-foreground" dateTime={a.at}>
                          {new Date(a.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </time>
                      </li>
                    );
                  })}
                </ol>
              </section>
            );
          })}
          {more && (
            <div className="text-center">
              <Button variant="outline" onClick={loadMore}>
                Load older activity
              </Button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
