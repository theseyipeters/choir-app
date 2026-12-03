"use client";

import Link from "next/link";
import { useState } from "react";
import { Download, ScrollText, Search } from "lucide-react";
import { useData } from "@/components/app-state";
import { Avatar, OUTCOME_META, OutcomeBadge, PersonBadges } from "@/components/person-badges";
import { Card, EmptyState, Input, PageHeader, Segmented, buttonClass, cn } from "@/components/ui";
import { fmtDate, NOT_REACHED } from "@/lib/format";

type Filter = "" | "reached" | "missed" | "call_back";

export default function CallLog() {
  const { S, P } = useData();
  const [q, setQ] = useState("");
  const [o, setO] = useState<Filter>("");
  const ql = q.toLowerCase();
  const base = S.assignments
    .map((a) => ({ a, s: S.sessions.find((s) => s.id === a.session_id), p: P[a.person_id], c: P[a.caller_id] }))
    .filter((x) => x.s && x.p && x.c && (x.a.outcome || x.a.note))
    .filter((x) => !ql || `${x.p.name} ${x.c.short_name} ${x.a.note}`.toLowerCase().includes(ql));
  const match = (outcome: string, f: Filter) => !f || (f === "missed" ? NOT_REACHED.includes(outcome) : outcome === f);
  const items = base.filter((x) => match(x.a.outcome, o)).sort((x, y) => y.s!.date.localeCompare(x.s!.date) || x.a.id - y.a.id);
  const weeks = [...new Set(items.map((x) => x.s!.id))];

  return (
    <>
      <PageHeader
        eyebrow="Records"
        title="Call log"
        description="Every call outcome and note, grouped by week."
        actions={
          <a href="/api/export/calllog" className={buttonClass("outline")}>
            <Download /> Export
          </a>
        }
      />
      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center">
        <div className="md:w-80">
          <Input icon={<Search />} placeholder="Search name, caller or note" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Segmented
          value={o}
          onChange={setO}
          options={[
            { value: "", label: "All", count: base.length },
            { value: "reached", label: "Reached", count: base.filter((x) => match(x.a.outcome, "reached")).length },
            { value: "call_back", label: "Call back", count: base.filter((x) => match(x.a.outcome, "call_back")).length },
            { value: "missed", label: "Not reached", count: base.filter((x) => match(x.a.outcome, "missed")).length },
          ]}
        />
      </div>

      {items.length ? (
        <div className="space-y-10">
          {weeks.map((wid) => {
            const s = S.sessions.find((x) => x.id === wid)!;
            const rows = items.filter((x) => x.s!.id === wid);
            return (
              <section key={wid}>
                <div className="mb-3 flex items-center gap-3">
                  <Link href={`/care/${wid}`} className="font-semibold hover:underline">
                    {fmtDate(s.date, true)}
                  </Link>
                  <span className="h-px flex-1 bg-border" />
                  <span className="text-xs text-muted-foreground">{rows.length} entries</span>
                </div>
                <ol className="relative space-y-2 border-l pl-6 md:ml-3">
                  {rows.map((x) => {
                    const M = OUTCOME_META[x.a.outcome] ?? OUTCOME_META[""];
                    const dot =
                      x.a.outcome === "reached"
                        ? "bg-success"
                        : x.a.outcome === "call_back"
                          ? "bg-amber"
                          : NOT_REACHED.includes(x.a.outcome)
                            ? "bg-maroon"
                            : "bg-muted-foreground/40";
                    return (
                      <li key={x.a.id} className="relative">
                        <span className={cn("absolute top-5 -left-[33px] grid size-4 place-items-center rounded-full ring-4 ring-background", dot)}>
                          <M.icon className="size-2.5 text-white" />
                        </span>
                        <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
                          <div className="flex min-w-0 flex-1 items-start gap-3">
                            <Avatar name={x.p.name} person={x.p} />
                            <div className="min-w-0">
                              <Link
                                href={`/people?person=${x.p.id}`}
                                className="flex flex-wrap items-center gap-1.5 font-medium hover:underline"
                              >
                                {x.p.name} <PersonBadges p={x.p} compact />
                              </Link>
                              <div className="text-xs text-muted-foreground">Called by {x.c.short_name}</div>
                              {x.a.note && <p className="mt-2 rounded-lg bg-muted px-3 py-2 text-[13px]">“{x.a.note}”</p>}
                            </div>
                          </div>
                          <OutcomeBadge outcome={x.a.outcome} />
                        </Card>
                      </li>
                    );
                  })}
                </ol>
              </section>
            );
          })}
        </div>
      ) : (
        <EmptyState icon={<ScrollText />} title="Nothing logged yet" description="Record outcomes on a Care Tuesday and they'll appear here." />
      )}
    </>
  );
}
