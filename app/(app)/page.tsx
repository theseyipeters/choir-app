"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Cake,
  CalendarPlus,
  Crown,
  DatabaseBackup,
  HandHeart,
  ListChecks,
  Lock,
  MessageCircle,
  Mic2,
  PhoneCall,
  PhoneIncoming,
  Shuffle,
  UserPlus,
  UserRoundPlus,
  Users,
  Wrench,
  Mic,
} from "lucide-react";
import { AddMembersDialog } from "@/components/add-members";
import { useStartRehearsal } from "@/components/rehearsal";
import { useData } from "@/components/app-state";
import { Avatar, VOICE_BAR } from "@/components/person-badges";
import { Badge, Button, Card, CardContent, CardHeader, EmptyState, PageHeader, ProgressRing, Stat, buttonClass, cn } from "@/components/ui";
import { callers, choirSettings, digits, eventWhenWhere, fmtDate, isActive, nextTuesday, NOT_REACHED, sessionGroups, upcomingBirthdays, waLink } from "@/lib/format";

const VOICES = ["Soprano", "Alto", "Tenor", "Bass"];

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}
function daysUntil(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  return Math.round((new Date(y, m - 1, d).getTime() - t.getTime()) / 86400000);
}

export default function OverviewPage() {
  return (
    <Suspense>
      <Overview />
    </Suspense>
  );
}

function Overview() {
  const { S, P, act } = useData();
  const router = useRouter();
  const pathname = usePathname();
  const adding = useSearchParams().get("add") === "members";
  const setAdding = (on: boolean) => router.push(on ? `${pathname}?add=members` : pathname, { scroll: false });
  const [locking, setLocking] = useState(false);

  const { choir } = choirSettings(S);
  const ch = S.people.filter((p) => p.type === "chorister" && isActive(p));
  const vol = S.people.filter((p) => p.type === "volunteer" && isActive(p));
  const leaders = S.people.filter((p) => p.is_leader && isActive(p));
  const latest = S.sessions[0];
  const as = latest ? S.assignments.filter((a) => a.session_id === latest.id) : [];
  const reached = as.filter((a) => a.outcome === "reached").length;
  const notReached = as.filter((a) => NOT_REACHED.includes(a.outcome)).length;
  const callBack = as.filter((a) => a.outcome === "call_back").length;
  const pending = as.filter((a) => !a.outcome).length;
  const groups = latest ? sessionGroups(S, P, latest) : [];
  const isTuesday = new Date().getDay() === 2;
  const nt = nextTuesday();
  const latestIsUpcoming = !!latest && daysUntil(latest.date) >= 0;

  const noVoice = ch.filter((p) => !p.voice_part).length;
  type Check = { text: string; kind: "phone" | "dup" | "voice" | "status"; href?: string };
  const checks: Check[] = [];
  S.people
    .filter((p) => isActive(p) && digits(p.phone).length !== 11)
    .forEach((p) =>
      checks.push({ kind: "phone", text: `${p.name}'s phone "${p.phone || "empty"}" isn't 11 digits`, href: `/people?person=${p.id}` }),
    );
  const seen: Record<string, { name: string; id: number }[]> = {};
  S.people.filter(isActive).forEach((p) => {
    const d = digits(p.phone);
    if (d.length >= 10) (seen[d] ||= []).push({ name: p.name, id: p.id });
  });
  Object.values(seen)
    .filter((n) => n.length > 1)
    .forEach((n) => checks.push({ kind: "dup", text: `${n.map((x) => x.name).join(" & ")} share a phone number`, href: `/people?person=${n[0].id}` }));
  if (noVoice) checks.push({ kind: "voice", text: `${noVoice} choristers have no voice part yet`, href: "/people" });
  const noStatus = ch.filter((p) => !p.status).length;
  if (noStatus) checks.push({ kind: "status", text: `${noStatus} choristers have no status (Active / Inactive) yet`, href: "/people" });

  const today = new Date().toISOString().slice(0, 10);
  const upcomingEvents = S.events.filter((e) => e.date && e.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const ev = upcomingEvents[0] ?? S.events[0];
  const evUpcoming = !!upcomingEvents[0];
  const volLabel = S.labels.find((l) => l.system === "volunteer");
  const volCount = volLabel ? S.people.filter((p) => isActive(p) && p.labels?.includes(volLabel.id)).length : vol.length;
  const evEntries = ev ? S.entries.filter((x) => x.event_id === ev.id && x.included) : [];

  const lockWeek = async () => {
    if (!latest) return;
    setLocking(true);
    await act("/api/sessions/lock", { id: latest.id, locked: true }, "Groups saved and locked for the week");
    setLocking(false);
  };

  return (
    <div className="space-y-6">
      <AddMembersDialog open={adding} onClose={() => setAdding(false)} />

      <PageHeader
        eyebrow={new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
        title="Overview"
        description={`${greeting()}, ${choir}. ${
          latestIsUpcoming
            ? `${as.length - pending} of ${as.length} people called for ${fmtDate(latest.date, true)}.`
            : isTuesday
              ? "It's Care Tuesday. Shuffle the list and send each caller their group."
              : `Next Care Tuesday is ${fmtDate(nt, true)}, in ${daysUntil(nt)} day${daysUntil(nt) === 1 ? "" : "s"}.`
        }`}
      />

      {/* ---------- Quick actions ---------- */}
      <section aria-label="Quick actions" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <QuickAction primary icon={<UserPlus />} label="Add members" hint="Several at once" onClick={() => setAdding(true)} />
        {latestIsUpcoming ? (
          <QuickAction icon={<PhoneIncoming />} label="Open this week" hint={`${pending} still to call`} href={`/care/${latest.id}`} />
        ) : (
          <QuickAction icon={<Shuffle />} label="Start Care Tuesday" hint={fmtDate(nt, true)} href="/care#new" />
        )}
        <QuickAction icon={<CalendarPlus />} label="New event" hint="Attendance list" href="/events#new" />
        {ev ? (
          <QuickAction icon={<ListChecks />} label="Take attendance" hint={ev.name} href={`/events/${ev.id}`} />
        ) : (
          <QuickAction icon={<UserRoundPlus />} label="Add one person" hint="With full details" href="/people?new=1" />
        )}
        <RehearsalAction />
        <QuickAction icon={<DatabaseBackup />} label="Back up data" hint="Download .json" href="/api/backup" />
      </section>

      {/* ---------- Stats ---------- */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Choristers" value={ch.length} icon={<Users />} hint={noVoice ? `${noVoice} without a voice part` : "All voice parts set"} />
        <Stat label={volLabel?.name ?? "Volunteers"} value={volCount} icon={<HandHeart />} tone="volunteer" hint={`${volCount - vol.length > 0 ? `${volCount - vol.length} now also choristers` : "Active this season"}`} />
        <Stat label="Leaders" value={leaders.length} icon={<Crown />} tone="maroon" hint="Off the call lists" />
        <Stat label="Callers" value={callers(S).length} icon={<PhoneCall />} tone="gold" hint="Each gets a group weekly" />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* ---------- Care progress ---------- */}
        <Card className="flex flex-col lg:col-span-7">
          <CardHeader
            icon={<PhoneCall />}
            title="Care calls"
            description={latest ? `${latest.label} · ${fmtDate(latest.date, true)}` : "No weeks yet"}
            action={
              latest && (
                <Link href={`/care/${latest.id}`} className={buttonClass("outline", "sm")}>
                  Open <ArrowRight />
                </Link>
              )
            }
          />
          <CardContent className="flex-1">
            {latest ? (
              <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
                <ProgressRing
                  size={132}
                  stroke={10}
                  total={as.length}
                  segments={[
                    { value: reached, className: "stroke-success" },
                    { value: callBack, className: "stroke-amber" },
                    { value: notReached, className: "stroke-maroon" },
                  ]}
                >
                  <div>
                    <div className="text-3xl font-semibold tabular-nums">{as.length - pending}</div>
                    <div className="text-xs text-muted-foreground">of {as.length} called</div>
                  </div>
                </ProgressRing>
                <div className="flex-1 space-y-4">
                  <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                    <Legend color="bg-success" label="Reached" value={reached} />
                    <Legend color="bg-amber" label="Call back" value={callBack} />
                    <Legend color="bg-maroon" label="Not reached" value={notReached} />
                    <Legend color="bg-muted-foreground/30" label="Not called" value={pending} />
                  </div>
                  <div className="space-y-2 border-t pt-4">
                    {groups.slice(0, 4).map((g) => {
                      const d = g.items.filter((a) => a.outcome).length;
                      return (
                        <div key={g.caller.id} className="flex items-center gap-3">
                          <Avatar name={g.caller.short_name} person={g.caller} className="size-6 text-[9px]" />
                          <span className="w-28 truncate text-[13px]">{g.caller.short_name}</span>
                          <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
                            <div className="h-full rounded-full bg-foreground" style={{ width: `${(d / (g.items.length || 1)) * 100}%` }} />
                          </div>
                          <span className="w-9 text-right font-mono text-xs text-muted-foreground">
                            {d}/{g.items.length}
                          </span>
                        </div>
                      );
                    })}
                    {groups.length > 4 && <p className="text-xs text-muted-foreground">+ {groups.length - 4} more callers</p>}
                  </div>
                </div>
              </div>
            ) : (
              <EmptyState icon={<PhoneCall />} title="No Care Tuesday yet" description="Start the first week to shuffle call groups." />
            )}
          </CardContent>
          {latest && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3.5">
              {latest.locked ? (
                <span className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Lock className="size-4" /> Groups saved for this week
                </span>
              ) : (
                <>
                  <span className="flex items-center gap-2 text-sm">
                    <Badge variant="gold">Draft</Badge>
                    <span className="text-muted-foreground">Groups aren&apos;t locked in yet</span>
                  </span>
                  <Button size="sm" onClick={lockWeek} disabled={locking}>
                    <Lock /> {locking ? "Saving…" : "Save groups for the week"}
                  </Button>
                </>
              )}
            </div>
          )}
        </Card>

        <div className="space-y-6 lg:col-span-5">
          {/* ---------- Voice parts ---------- */}
          <Card>
            <CardHeader icon={<Mic2 />} title="Voice parts" description={noVoice ? `${noVoice} still to assign` : "Every chorister placed"} />
            <CardContent>
              <div className="flex h-2 gap-px overflow-hidden rounded-full bg-muted">
                {VOICES.map((v) => {
                  const n = ch.filter((p) => p.voice_part === v).length;
                  return <div key={v} className={VOICE_BAR[v]} style={{ width: `${(n / (ch.length || 1)) * 100}%` }} />;
                })}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                {VOICES.map((v) => (
                  <Legend key={v} color={VOICE_BAR[v]} label={v} value={ch.filter((p) => p.voice_part === v).length} />
                ))}
              </div>
            </CardContent>
          </Card>

          <BirthdaysCard />

          {/* ---------- Latest event ---------- */}
          {ev && (
            <Link href={`/events/${ev.id}`} className="group block">
              <Card className="p-5 transition-colors group-hover:border-foreground/25">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-maroon">{evUpcoming ? "Next event" : "Latest event"}</div>
                    <div className="mt-0.5 truncate font-semibold">{ev.name}</div>
                  </div>
                  <ArrowUpRight className="size-4 text-muted-foreground group-hover:text-foreground" />
                </div>
                {eventWhenWhere(ev) && <div className="mt-0.5 truncate text-xs text-muted-foreground">{eventWhenWhere(ev)}</div>}
                <div className="mt-4 flex gap-8">
                  <div>
                    <div className="text-2xl font-semibold tabular-nums">{evEntries.filter((x) => x.d1 === 1).length}</div>
                    <div className="text-xs text-muted-foreground">attending</div>
                  </div>
                  <div>
                    <div className="text-2xl font-semibold tabular-nums">{evEntries.filter((x) => x.d1 == null).length}</div>
                    <div className="text-xs text-muted-foreground">to confirm</div>
                  </div>
                </div>
              </Card>
            </Link>
          )}
        </div>
      </div>

      {/* ---------- Tidy up ---------- */}
      <Card>
        <CardHeader
          icon={<Wrench />}
          title="Needs attention"
          description="Small fixes that keep call lists accurate"
          action={checks.length ? <Badge variant="gold">{checks.length} to fix</Badge> : <Badge variant="success">All good</Badge>}
        />
        <CardContent>
          {checks.length ? (
            <ul className="divide-y rounded-lg border">
              {checks.map((c) => (
                <li key={c.text}>
                  <Link href={c.href ?? "/people"} className="group flex items-center gap-3 px-3.5 py-2.5 text-sm transition-colors hover:bg-muted/60">
                    <span className={cn("size-1.5 shrink-0 rounded-full", c.kind === "phone" || c.kind === "dup" ? "bg-maroon" : "bg-amber")} />
                    <span className="flex-1">{c.text}</span>
                    <ArrowRight className="size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Nothing to fix.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function BirthdaysCard() {
  const { S } = useData();
  const list = upcomingBirthdays(S.people, 30);
  const missing = S.people.filter((p) => isActive(p) && !p.dob).length;
  const todayCount = list.filter((b) => b.inDays === 0).length;
  const when = (n: number, d: Date) =>
    n === 0 ? "Today" : n === 1 ? "Tomorrow" : n < 7 ? d.toLocaleDateString(undefined, { weekday: "long" }) : fmtDate(toIsoDate(d));
  return (
    <Card>
      <CardHeader
        icon={<Cake />}
        title="Birthdays"
        description={list.length ? "Next 30 days" : "None in the next 30 days"}
        action={todayCount ? <Badge variant="gold">{todayCount} today</Badge> : undefined}
      />
      <CardContent>
        {list.length > 0 && (
          <ul className="-mx-2 space-y-0.5">
            {list.slice(0, 6).map(({ p, date, inDays, turning }) => (
              <li key={p.id} className={cn("flex items-center gap-3 rounded-lg px-2 py-1.5", inDays === 0 && "bg-amber/12")}>
                <Avatar name={p.short_name || p.name} person={p} className="size-7 text-[10px]" />
                <Link href={`/people?person=${p.id}`} className="min-w-0 flex-1 hover:underline">
                  <span className="block truncate text-[13px] font-medium">{p.short_name || p.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {when(inDays, date)}
                    {turning ? ` · turns ${turning}` : ""}
                  </span>
                </Link>
                {p.phone && (
                  <a
                    href={waLink(p.phone, `Happy birthday, ${(p.short_name || p.name).split(" ")[0]}! 🎉`)}
                    target="_blank"
                    rel="noreferrer"
                    className={buttonClass(inDays === 0 ? "outline" : "ghost", "icon-sm")}
                    aria-label={`WhatsApp ${p.short_name || p.name}`}
                    title="Send a birthday message on WhatsApp"
                  >
                    <MessageCircle />
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
        {list.length > 6 && <p className="mt-2 text-xs text-muted-foreground">+ {list.length - 6} more this month</p>}
        {missing > 0 && (
          <p className={cn("text-xs text-muted-foreground", list.length > 0 && "mt-3 border-t pt-3")}>
            {missing} {missing === 1 ? "person has" : "people have"} no date of birth yet. Add it on their page in People.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

const toIsoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function Legend({ color, label, value }: { color: string; label: string; value: number }) {
  return (
    <div className="flex items-center gap-2">
      <span className={cn("size-2 rounded-full", color)} />
      <span className="flex-1 text-muted-foreground">{label}</span>
      <span className="font-medium tabular-nums">{value}</span>
    </div>
  );
}

function RehearsalAction() {
  const { start, existing } = useStartRehearsal();
  return (
    <QuickAction
      icon={<Mic />}
      label={existing ? "Open rehearsal" : "Start rehearsal"}
      hint={existing ? "Show check-in QR" : "Today, with check-in QR"}
      onClick={start}
    />
  );
}

function QuickAction({
  icon,
  label,
  hint,
  href,
  onClick,
  primary,
}: {
  icon: ReactNode;
  label: string;
  hint?: string;
  href?: string;
  onClick?: () => void;
  primary?: boolean;
}) {
  const cls = cn(
    "group flex h-full flex-col gap-3 rounded-xl border p-4 text-left transition-colors",
    primary ? "border-foreground bg-foreground text-background hover:bg-foreground/90" : "bg-card hover:border-foreground/25 hover:bg-muted/40",
  );
  const body = (
    <>
      <span className={cn("[&_svg]:size-5", primary ? "text-amber" : "text-muted-foreground group-hover:text-foreground")}>{icon}</span>
      <span className="min-w-0">
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className={cn("block truncate text-xs", primary ? "text-background/60" : "text-muted-foreground")}>{hint}</span>}
      </span>
    </>
  );
  if (href?.startsWith("/api/"))
    return (
      <a href={href} className={cls}>
        {body}
      </a>
    );
  if (href)
    return (
      <Link href={href} className={cls}>
        {body}
      </Link>
    );
  return (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  );
}
