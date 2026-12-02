"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, HandHeart, Lock, PhoneCall, Repeat, Shuffle, Smartphone } from "lucide-react";
import { useData } from "@/components/app-state";
import { DatePicker, nextWeekday } from "@/components/date-picker";
import { AvatarStack } from "@/components/person-badges";
import { Badge, Button, Card, EmptyState, Field, Input, PageHeader, SectionTitle, cn } from "@/components/ui";
import { callers, fmtDate, isPool, nextTuesday, NOT_REACHED } from "@/lib/format";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default function CareList() {
  const { S, P, act } = useData();
  const router = useRouter();
  const [date, setDate] = useState(nextTuesday);
  const [label, setLabel] = useState("Care Tuesday");
  const [busy, setBusy] = useState(false);
  const dateRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (location.hash === "#new") dateRef.current?.focus();
  }, []);

  const create = async () => {
    setBusy(true);
    const r = await act<{ id: number }>("/api/sessions/create", { date, label }, "Draft groups ready. Save them when you're happy");
    setBusy(false);
    if (r) router.push(`/care/${r.id}`);
  };

  const nCallers = callers(S).length;
  const nPool = S.people.filter(isPool).length;
  const nOff = S.people.filter((p) => p.no_calls && !p.is_leader && !p.is_caller).length;

  return (
    <>
      <PageHeader
        eyebrow="Weekly ministry"
        title="Care Tuesday"
        description="Shuffle everyone who isn't a leader across the callers, then send each caller their list on WhatsApp."
      />

      <Card id="new" className="mb-10 scroll-mt-24 p-5 sm:p-6">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
          <div>
            <h2 className="text-base font-semibold">Start a new week</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {nPool} people will be spread across {nCallers} callers, about {nCallers ? Math.round(nPool / nCallers) : 0} each. You can reshuffle
              the draft as often as you like, then save to lock it in.
              {nOff > 0 && (
                <>
                  {" "}
                  <Link href="/people" className="underline underline-offset-2 hover:text-foreground">
                    {nOff} {nOff === 1 ? "person is" : "people are"} off the calling list
                  </Link>
                  .
                </>
              )}
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-[190px_1fr]">
              <Field label="Date">
                <DatePicker
                  ref={dateRef}
                  value={date}
                  onChange={(d) => d && setDate(d)}
                  highlightWeekday={2}
                  marked={Object.fromEntries(S.sessions.map((s) => [s.date, `${s.label} already exists`]))}
                  presets={[
                    { label: "Next Tuesday", date: nextWeekday(2) },
                    { label: "Tuesday after", date: nextWeekday(2, nextWeekday(2)) },
                  ]}
                />
              </Field>
              <Field label="Label">
                <Input value={label} onChange={(e) => setLabel(e.target.value)} />
              </Field>
            </div>
            <Button className="mt-4" onClick={create} disabled={busy}>
              <Shuffle /> {busy ? "Shuffling…" : "Create draft groups"}
            </Button>
          </div>
          <ul className="divide-y self-center rounded-lg border">
            {[
              { icon: <Repeat />, t: "Fresh pairings", d: "Nobody gets the same caller as last week." },
              { icon: <HandHeart />, t: "Fair to recruiters", d: "Volunteers aren't called by whoever recruited them." },
              { icon: <Smartphone />, t: "Shared phones stay together", d: "People on one number land in the same group." },
            ].map((r) => (
              <li key={r.t} className="flex items-start gap-3 p-3.5">
                <span className="mt-0.5 text-muted-foreground [&_svg]:size-4">{r.icon}</span>
                <div>
                  <div className="text-sm font-medium">{r.t}</div>
                  <div className="text-xs text-muted-foreground">{r.d}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </Card>

      <SectionTitle>Past weeks</SectionTitle>
      {S.sessions.length ? (
        <Card className="divide-y overflow-hidden">
          {S.sessions.map((s) => {
            const as = S.assignments.filter((a) => a.session_id === s.id);
            const done = as.filter((a) => a.outcome).length;
            const reached = as.filter((a) => a.outcome === "reached").length;
            const missed = as.filter((a) => NOT_REACHED.includes(a.outcome)).length;
            const pct = as.length ? (done / as.length) * 100 : 0;
            const callerNames = [...new Set(as.map((a) => a.caller_id))].map((id) => P[id]?.short_name).filter(Boolean) as string[];
            const [, m, d] = s.date.split("-").map(Number);
            const complete = as.length > 0 && done === as.length;
            return (
              <Link key={s.id} href={`/care/${s.id}`} className="group flex items-center gap-4 p-4 transition-colors hover:bg-muted/40 sm:gap-6 sm:px-5">
                  <div
                    className={cn(
                      "flex w-14 shrink-0 flex-col items-center rounded-lg border py-1.5",
                      complete && "border-success/40 text-success",
                    )}
                  >
                    <span className="text-[10px] font-medium text-muted-foreground uppercase">{MONTHS[m - 1]}</span>
                    <span className="text-xl leading-tight font-semibold tabular-nums">{d}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 font-medium">
                      {s.label}
                      {s.locked ? (
                        <Badge>
                          <Lock /> Locked
                        </Badge>
                      ) : (
                        <Badge variant="gold">Draft</Badge>
                      )}
                      <span className="hidden text-xs font-normal text-muted-foreground sm:inline">· {fmtDate(s.date, true)}</span>
                    </div>
                    <div className="mt-0.5 text-[13px] text-muted-foreground">
                      {as.length} people · {reached} reached
                      {missed ? ` · ${missed} not reached` : null}
                    </div>
                    <div className="mt-2.5 flex items-center gap-3">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted sm:max-w-xs">
                        <div className={cn("h-full rounded-full", complete ? "bg-success" : "bg-foreground")} style={{ width: `${pct}%` }} />
                      </div>
                      <span className="font-mono text-xs text-muted-foreground">
                        {done}/{as.length}
                      </span>
                    </div>
                  </div>
                  <div className="hidden md:block">
                    <AvatarStack names={callerNames} />
                  </div>
                  <ArrowRight className="size-4 text-muted-foreground group-hover:text-foreground" />
              </Link>
            );
          })}
        </Card>
      ) : (
        <EmptyState icon={<PhoneCall />} title="No weeks yet" description="Pick a date above to create the first call list." />
      )}
    </>
  );
}
