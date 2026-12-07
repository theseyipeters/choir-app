"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRightLeft, Copy, MoreHorizontal, PhoneCall, PhoneOff, Download, Eye, EyeOff, Lock, LockOpen, Search, Shuffle, Trash2, UserMinus, UserPlus } from "lucide-react";
import { useData } from "@/components/app-state";
import { Avatar, OUTCOME_META, PersonBadges } from "@/components/person-badges";
import { WhatsAppPreview } from "@/components/whatsapp-preview";
import {
  Badge,
  Button,
  Card,
  Input,
  Menu,
  MenuItem,
  MenuLabel,
  Mono,
  PageHeader,
  ProgressRing,
  Segmented,
  Select,
  buttonClass,
  cn,
} from "@/components/ui";
import { callers, careMessage, copyText, digits, fmtDate, isPool, NOT_REACHED, sessionGroups } from "@/lib/format";
import { EXCLUDED_STATUSES, OUTCOMES, type Assignment, type Outcome, type Person } from "@/lib/types";

const OUT_STYLE: Record<string, string> = {
  reached: "border-success bg-success text-white dark:text-black",
  call_back: "border-amber bg-amber text-gold-foreground",
  no_answer: "border-maroon bg-maroon text-white dark:text-black",
  switched_off: "border-maroon bg-maroon text-white dark:text-black",
  wrong_number: "border-maroon bg-maroon text-white dark:text-black",
};
const ROW_ACCENT: Record<string, string> = {
  reached: "before:bg-success",
  call_back: "before:bg-amber",
  no_answer: "before:bg-maroon",
  switched_off: "before:bg-maroon",
  wrong_number: "before:bg-maroon",
};

type Show = "all" | "todo" | "done";

export default function CareSession() {
  const { S, P, act, confirm } = useData();
  const router = useRouter();
  const id = Number(useParams<{ id: string }>().id);
  const s = S.sessions.find((x) => x.id === id);
  const [show, setShow] = useState<Show>("all");
  const [preview, setPreview] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!s) router.replace("/care");
  }, [s, router]);
  if (!s) return null;

  const locked = !!s.locked;
  const groups = sessionGroups(S, P, s);
  const all = groups.flatMap((g) => g.items);
  const count = (f: (a: Assignment) => boolean) => all.filter(f).length;
  const placed = new Set(all.map((a) => a.person_id));
  const missing = S.people.filter((p) => isPool(p) && !placed.has(p.id));
  const callerList = callers(S);
  const reached = count((a) => a.outcome === "reached");
  const notReached = count((a) => NOT_REACHED.includes(a.outcome));
  const callBack = count((a) => a.outcome === "call_back");
  const pending = count((a) => !a.outcome);
  const logged = all.length - pending + count((a) => !!a.note && !a.outcome);
  const visible = (a: Assignment) => show === "all" || (show === "todo" ? !a.outcome || a.outcome === "call_back" : !!a.outcome);

  const setOutcome = (a: Assignment, o: Outcome) =>
    act("/api/assignments/update", { id: a.id, outcome: a.outcome === o ? "" : o }, a.outcome === o ? "Cleared" : OUTCOMES.find((x) => x[0] === o)?.[1]);

  const reshuffle = async () => {
    if (
      logged === 0 ||
      (await confirm({
        title: "Shuffle everyone again?",
        description: "Outcomes and notes already recorded for this week will be cleared.",
        confirmLabel: "Shuffle",
        destructive: true,
      }))
    )
      act("/api/sessions/randomize", { id: s.id }, "Reshuffled");
  };
  const lock = async (on: boolean) => {
    if (
      !on &&
      !(await confirm({
        title: "Unlock this week's groups?",
        description: "You'll be able to reshuffle and move people again. Recorded outcomes stay unless you reshuffle.",
        confirmLabel: "Unlock",
      }))
    )
      return;
    setSaving(true);
    await act("/api/sessions/lock", { id: s.id, locked: on }, on ? "Groups saved and locked for the week" : "Groups unlocked");
    setSaving(false);
  };
  const remove = async () => {
    if (
      await confirm({
        title: "Delete this week?",
        description: "This removes the call list and all of its notes.",
        confirmLabel: "Delete week",
        destructive: true,
      })
    ) {
      if (await act("/api/sessions/delete", { id: s.id }, "Deleted")) router.push("/care");
    }
  };

  return (
    <>
      <PageHeader
        back={
          <Link href="/care" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" /> All weeks
          </Link>
        }
        eyebrow={s.label}
        title={
          <span className="inline-flex flex-wrap items-center gap-3">
            {fmtDate(s.date, true)}
            {locked ? (
              <Badge variant="default" className="font-sans text-xs">
                <Lock /> Locked
              </Badge>
            ) : (
              <Badge variant="gold" className="font-sans text-xs">
                Draft
              </Badge>
            )}
          </span>
        }
        description={`${groups.length} callers · ${all.length} people to check on, ${count((a) => P[a.person_id].type === "volunteer")} of them volunteers`}
        actions={
          <>
            <Button variant="destructive-ghost" size="icon" onClick={remove} title="Delete week" aria-label="Delete week">
              <Trash2 />
            </Button>
            <a href={`/api/export/session?id=${s.id}`} className={buttonClass("outline")}>
              <Download /> CSV
            </a>
            {!locked && (
              <Button variant="outline" onClick={reshuffle}>
                <Shuffle /> Reshuffle
              </Button>
            )}
            <Button onClick={() => copyText(groups.map((g) => careMessage(S, P, s, g)).join("\n\n———————\n\n"))}>
              <Copy /> Copy all messages
            </Button>
          </>
        }
      />

      {!locked && (
        <div className="mb-6 flex flex-col gap-3 rounded-xl border border-amber/50 bg-amber/10 p-4 sm:flex-row sm:items-center">
          <div className="flex-1 text-sm">
            <span className="font-medium">These groups are a draft.</span>{" "}
            <span className="text-muted-foreground">Reshuffle or move people until you&apos;re happy, then save to lock them in for the week.</span>
          </div>
          <Button onClick={() => lock(true)} disabled={saving}>
            <Lock /> Save groups
          </Button>
        </div>
      )}

      {/* ---------- Summary ---------- */}
      <Card className="mb-6 flex flex-col gap-6 p-5 sm:flex-row sm:items-center">
        <ProgressRing
          size={92}
          stroke={8}
          total={all.length}
          segments={[
            { value: reached, className: "stroke-success" },
            { value: callBack, className: "stroke-amber" },
            { value: notReached, className: "stroke-maroon" },
          ]}
        >
          <div>
            <div className="text-xl font-semibold tabular-nums">{all.length ? Math.round(((all.length - pending) / all.length) * 100) : 0}%</div>
            <div className="text-[10px] text-muted-foreground">called</div>
          </div>
        </ProgressRing>
        <div className="grid flex-1 grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border md:grid-cols-4">
          {[
            { l: "Reached", v: reached, d: "bg-success" },
            { l: "Call back", v: callBack, d: "bg-amber" },
            { l: "Not reached", v: notReached, d: "bg-maroon" },
            { l: "Not called yet", v: pending, d: "bg-muted-foreground/40" },
          ].map((x) => (
            <div key={x.l} className="bg-card px-4 py-3">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className={cn("size-1.5 rounded-full", x.d)} />
                {x.l}
              </div>
              <div className="mt-0.5 text-2xl font-semibold tabular-nums">{x.v}</div>
            </div>
          ))}
        </div>
      </Card>

      {missing.length > 0 && (
        <Card className="mb-6 p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-medium">
            <UserPlus className="size-4 text-amber" />
            {missing.length} not on any list yet
          </div>
          <div className="flex flex-wrap gap-2">
            {missing.map((p) => (
              <div key={p.id} className="flex items-center gap-2 rounded-lg border py-1 pr-1 pl-2.5 text-sm">
                {p.name}
                <PersonBadges p={p} compact />
                <Select
                  className="h-7 w-auto text-xs"
                  value=""
                  onChange={(e) =>
                    e.target.value && act("/api/assignments/add", { session_id: s.id, caller_id: +e.target.value, person_id: p.id }, `${p.short_name} added`)
                  }
                >
                  <option value="">Add to…</option>
                  {callerList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.short_name}
                    </option>
                  ))}
                </Select>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold">Groups</h2>
        <Segmented
          size="sm"
          value={show}
          onChange={setShow}
          options={[
            { value: "all", label: "Everyone", count: all.length },
            { value: "todo", label: "To call", count: pending + callBack },
            { value: "done", label: "Done", count: all.length - pending },
          ]}
        />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2 2xl:grid-cols-3">
        {groups.map((g) => {
          const done = g.items.filter((a) => a.outcome).length;
          const items = g.items.filter(visible);
          const showing = preview === g.caller.id;
          const msg = careMessage(S, P, s, g);
          return (
            <Card key={g.caller.id}>
              <div className="flex items-center gap-3 border-b px-4 py-3">
                <Avatar name={g.caller.short_name} person={g.caller} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium">{g.caller.short_name}</span>
                    <span className="text-xs text-muted-foreground">Group {g.n}</span>
                  </div>
                  <a href={`tel:${digits(g.caller.phone)}`} className="text-xs text-muted-foreground hover:text-foreground">
                    <Mono>{g.caller.phone}</Mono>
                  </a>
                </div>
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {done}/{g.items.length}
                </span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setPreview(showing ? null : g.caller.id)}
                  title={showing ? "Hide message" : "Preview message"}
                  aria-label={showing ? "Hide message" : "Preview message"}
                >
                  {showing ? <EyeOff /> : <Eye />}
                </Button>
                <Button variant="outline" size="sm" onClick={() => copyText(msg)}>
                  <Copy /> Copy
                </Button>
              </div>
              <div className="h-0.5 bg-muted">
                <div className="h-full bg-foreground transition-all" style={{ width: `${(done / (g.items.length || 1)) * 100}%` }} />
              </div>

              {showing && (
                <div className="border-b">
                  <WhatsAppPreview text={msg} className="max-h-80" />
                </div>
              )}

              <ul className="divide-y">
                {items.map((a) => {
                  const p = P[a.person_id];
                  return (
                    <li
                      key={a.id}
                      className={cn(
                        "relative space-y-2.5 px-4 py-3 before:absolute before:inset-y-3 before:left-0 before:w-0.5 before:rounded-r-full",
                        ROW_ACCENT[a.outcome],
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                            {p.name} <PersonBadges p={p} compact />
                            {a.manual && (
                              <span title="Added to this group by hand. Stays put if the week is reshuffled.">
                                <Badge variant="info" className="gap-1">
                                  <UserPlus /> Added by hand
                                </Badge>
                              </span>
                            )}
                          </div>
                          <a href={`tel:${digits(p.phone)}`} className="text-xs text-muted-foreground hover:text-foreground">
                            <Mono>{p.phone}</Mono>
                          </a>
                        </div>
                        <Menu
                          trigger={({ toggle }) => (
                            <Button variant="ghost" size="icon-sm" onClick={toggle} title="More" aria-label={`Options for ${p.name}`}>
                              <MoreHorizontal />
                            </Button>
                          )}
                        >
                          {(close) => (
                            <>
                              {!locked && (
                                <>
                                  <MenuLabel>Move to</MenuLabel>
                                  {callerList.map((c) => (
                                    <MenuItem
                                      key={c.id}
                                      active={c.id === a.caller_id}
                                      onClick={() => {
                                        close();
                                        if (c.id !== a.caller_id) act("/api/assignments/update", { id: a.id, caller_id: c.id }, `Moved to ${c.short_name}`);
                                      }}
                                    >
                                      <ArrowRightLeft /> {c.short_name}
                                    </MenuItem>
                                  ))}
                                  <div className="my-1 border-t" />
                                </>
                              )}
                              {a.manual && (
                                <>
                                  <MenuItem
                                    className="text-maroon"
                                    onClick={() => {
                                      close();
                                      act("/api/assignments/delete", { id: a.id }, `${p.short_name} removed from this week`);
                                    }}
                                  >
                                    <UserMinus /> Remove from this week
                                  </MenuItem>
                                  <div className="my-1 border-t" />
                                </>
                              )}
                              {p.no_calls ? (
                                <MenuItem
                                  onClick={() => {
                                    close();
                                    act("/api/people/calls", { id: p.id, include: true }, `${p.short_name} is back on the calling list`);
                                  }}
                                >
                                  <PhoneCall /> Add back to calling list
                                </MenuItem>
                              ) : (
                                <MenuItem
                                  className="text-maroon"
                                  onClick={async () => {
                                    close();
                                    if (
                                      await confirm({
                                        title: `Remove ${p.name} from the calling list?`,
                                        description: locked
                                          ? "They won't be included in future Care Tuesday shuffles. This week's groups are locked, so they stay in this week. You can turn it back on from their profile."
                                          : "They'll be taken out of this week's draft and left out of future shuffles. They stay in the choir and on event lists. You can turn it back on from their profile.",
                                        confirmLabel: "Remove from list",
                                      })
                                    )
                                      act("/api/people/calls", { id: p.id, include: false, session_id: s.id }, `${p.short_name} removed from the calling list`);
                                  }}
                                >
                                  <PhoneOff /> Remove from calling list
                                </MenuItem>
                              )}
                            </>
                          )}
                        </Menu>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {OUTCOMES.filter(([o]) => o).map(([o, label]) => {
                          const M = OUTCOME_META[o];
                          const on = a.outcome === o;
                          return (
                            <button
                              key={o}
                              type="button"
                              onClick={() => setOutcome(a, o)}
                              title={label}
                              aria-pressed={on}
                              className={cn(
                                "inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors [&_svg]:size-3.5",
                                on ? OUT_STYLE[o] : "text-muted-foreground hover:border-foreground/30 hover:text-foreground",
                              )}
                            >
                              <M.icon />
                              {M.short}
                            </button>
                          );
                        })}
                      </div>
                      <Input
                        key={`${a.id}:${a.note}`}
                        defaultValue={a.note}
                        placeholder="Add a note…"
                        className="h-8 border-transparent bg-muted/60 text-xs hover:border-input focus-visible:bg-card"
                        onBlur={(e) => e.target.value !== a.note && act("/api/assignments/update", { id: a.id, note: e.target.value }, "Note saved")}
                        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                      />
                    </li>
                  );
                })}
                {!items.length && <li className="px-4 py-6 text-center text-sm text-muted-foreground">No one here.</li>}
              </ul>
              <div className="border-t px-3 py-2">
                <AddToGroup
                  caller={g.caller}
                  taken={placed}
                  onAdd={(p) =>
                    act(
                      "/api/assignments/add",
                      { session_id: s.id, caller_id: g.caller.id, person_id: p.id, manual: true },
                      `${p.short_name} added to ${g.caller.short_name}'s group`,
                    )
                  }
                />
              </div>
            </Card>
          );
        })}
      </div>

      {/* ---------- Save / lock bar ---------- */}
      <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-xl border bg-card p-5 sm:flex-row sm:items-center">
        {locked ? (
          <>
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 size-4 text-muted-foreground" />
              <div>
                <div className="text-sm font-medium">Groups saved for this week</div>
                <div className="text-xs text-muted-foreground">
                  Locked{s.locked_at ? ` on ${new Date(s.locked_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}` : ""}. Outcomes and
                  notes can still be recorded.
                </div>
              </div>
            </div>
            <Button variant="outline" onClick={() => lock(false)} disabled={saving}>
              <LockOpen /> Unlock groups
            </Button>
          </>
        ) : (
          <>
            <div>
              <div className="text-sm font-medium">Happy with these groups?</div>
              <div className="text-xs text-muted-foreground">Saving locks them in. Reshuffling and moving people are turned off until you unlock.</div>
            </div>
            <Button size="lg" onClick={() => lock(true)} disabled={saving}>
              <Lock /> {saving ? "Saving…" : "Save groups for the week"}
            </Button>
          </>
        )}
      </div>
    </>
  );
}

/** Why someone isn't in the weekly shuffle, shown next to their name in the picker. */
function offListReason(p: Person) {
  if (EXCLUDED_STATUSES.includes(p.status)) return p.status;
  if (p.is_leader) return "Leader";
  if (p.is_caller) return "Caller";
  if (p.no_calls) return "Off calling list";
  return "";
}

/** "Add someone" button for a group: search anyone not already in this week and put them in by hand. */
function AddToGroup({ caller, taken, onAdd }: { caller: Person; taken: Set<number>; onAdd: (p: Person) => void }) {
  return (
    <Menu
      align="start"
      size={{ w: 320, h: 380 }}
      className="w-80 p-0"
      trigger={({ toggle }) => (
        <Button variant="ghost" size="sm" onClick={toggle} className="w-full justify-start text-muted-foreground">
          <UserPlus /> Add someone
        </Button>
      )}
    >
      {(close) => <AddToGroupList caller={caller} taken={taken} onPick={(p) => (close(), onAdd(p))} />}
    </Menu>
  );
}

function AddToGroupList({ caller, taken, onPick }: { caller: Person; taken: Set<number>; onPick: (p: Person) => void }) {
  const { S } = useData();
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const list = useMemo(() => {
    const ql = q.trim().toLowerCase();
    const qd = digits(q);
    return S.people
      .filter((p) => p.id !== caller.id && !taken.has(p.id))
      .filter((p) => !ql || `${p.name} ${p.short_name}`.toLowerCase().includes(ql) || (qd.length >= 3 && digits(p.phone).includes(qd)))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [S.people, caller.id, taken, q]);
  const shown = list.slice(0, 50);
  const cur = Math.min(hi, shown.length - 1);

  return (
    <div>
      <div className="flex items-center gap-2 border-b px-3">
        <Search className="size-4 shrink-0 text-muted-foreground" />
        <input
          autoFocus
          value={q}
          onChange={(e) => (setQ(e.target.value), setHi(0))}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") (e.preventDefault(), setHi(Math.min(cur + 1, shown.length - 1)));
            else if (e.key === "ArrowUp") (e.preventDefault(), setHi(Math.max(cur - 1, 0)));
            else if (e.key === "Enter" && shown[cur]) (e.preventDefault(), onPick(shown[cur]));
          }}
          placeholder={`Add to ${caller.short_name}'s group…`}
          aria-label="Search people"
          className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
      </div>
      <ul className="max-h-72 overflow-y-auto p-1" role="listbox">
        {shown.map((p, i) => {
          const why = offListReason(p);
          return (
            <li key={p.id}>
              <button
                type="button"
                role="option"
                aria-selected={i === cur}
                onMouseEnter={() => setHi(i)}
                onClick={() => onPick(p)}
                className={cn("flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm", i === cur && "bg-muted")}
              >
                <Avatar name={p.name} person={p} className="size-7 text-[10px]" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{p.name}</span>
                  {p.phone && <span className="block font-mono text-[11px] text-muted-foreground">{p.phone}</span>}
                </span>
                {why && <span className="shrink-0 text-[11px] text-muted-foreground">{why}</span>}
              </button>
            </li>
          );
        })}
        {!shown.length && (
          <li className="px-3 py-6 text-center text-sm text-muted-foreground">{q ? "No one matches." : "Everyone is already in a group this week."}</li>
        )}
        {list.length > shown.length && <li className="px-3 py-2 text-xs text-muted-foreground">Keep typing to see more…</li>}
      </ul>
    </div>
  );
}
