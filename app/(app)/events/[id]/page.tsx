"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Check, Copy, Download, HelpCircle, MapPin, Pencil, Phone, QrCode, Search, Smartphone, Trash2, UserPlus, X } from "lucide-react";
import { useData } from "@/components/app-state";
import { CheckInQr } from "@/components/checkin-qr";
import { todayIso } from "@/components/rehearsal";
import { Combobox } from "@/components/combobox";
import { DatePicker, eventPresets } from "@/components/date-picker";
import { PersonLabels } from "@/components/labels";
import { Avatar } from "@/components/person-badges";
import { WhatsAppPreview } from "@/components/whatsapp-preview";
import {
  Badge,
  Button,
  Card,
  Checkbox,
  Dialog,
  Field,
  Input,
  PageHeader,
  ProgressRing,
  Segmented,
  Table,
  Td,
  Th,
  Toggle,
  buttonClass,
  cn,
} from "@/components/ui";
import { byLeader, byOrder, copyText, eventFieldOptions, eventMessage, fmtDate, isActive, lastVenueFor, nextTick, type EventFormat } from "@/lib/format";
import type { ChoirEvent, Tick, Visitor } from "@/lib/types";

type Show = "all" | "yes" | "no" | "unsure" | "off";

export default function EventView() {
  const { S, act, confirm, reload } = useData();
  const router = useRouter();
  const id = Number(useParams<{ id: string }>().id);
  const e = S.events.find((x) => x.id === id);
  const [qr, setQr] = useState(false);
  const isToday = e?.date === todayIso();
  // Opened from "Start rehearsal": show the QR straight away.
  useEffect(() => {
    if (new URLSearchParams(location.search).get("checkin")) {
      setQr(true);
      history.replaceState(null, "", location.pathname);
    }
  }, []);
  // On the day, keep the list live as people check in on their phones.
  useEffect(() => {
    if (!isToday || qr) return;
    const t = setInterval(reload, 10_000);
    return () => clearInterval(t);
  }, [isToday, qr, reload]);
  const [fmt, setFmt] = useState<EventFormat>("ticks");
  const [leadersFirst, setLeadersFirst] = useState(false);
  const [editing, setEditing] = useState(false);
  const [q, setQ] = useState("");
  const [show, setShow] = useState<Show>("all");
  useEffect(() => {
    if (!e) router.replace("/events");
  }, [e, router]);
  if (!e) return null;

  const en = Object.fromEntries(S.entries.filter((x) => x.event_id === id).map((x) => [x.person_id, x]));
  const rows = S.people
    .filter((p) => en[p.id] || isActive(p))
    .map((p) => ({ p, en: en[p.id] }))
    .sort((a, b) => (leadersFirst ? (a.p.type === b.p.type ? byLeader(a.p, b.p) : byOrder(a.p, b.p)) : byOrder(a.p, b.p)));
  const inc = rows.filter((r) => r.en && r.en.included);
  const cnt = (v: Tick) => inc.filter((r) => (v === null ? r.en.d1 == null : r.en.d1 === v)).length;
  const yes = cnt(1);
  const no = cnt(0);
  const unsure = cnt(null);
  const visitors = S.visitors.filter((v) => v.event_id === id);
  const newVisitors = visitors.filter((v) => !v.person_id);
  const message = eventMessage(S, e, rows, fmt, leadersFirst, newVisitors);

  const shown = rows.filter((r) => {
    if (q && !`${r.p.name} ${r.p.short_name}`.toLowerCase().includes(q.toLowerCase())) return false;
    const on = !!(r.en && r.en.included);
    if (show === "off") return !on;
    if (show === "all") return true;
    if (!on) return false;
    return show === "yes" ? r.en?.d1 === 1 : show === "no" ? r.en?.d1 === 0 : r.en?.d1 == null;
  });

  const update = (person_id: number, changes: Record<string, unknown>, msg?: string) =>
    act("/api/entries/update", { event_id: id, person_id, ...changes }, msg);

  const remove = async () => {
    if (await confirm({ title: "Delete this event?", description: "All ticks and reasons will be lost.", confirmLabel: "Delete event", destructive: true }))
      if (await act("/api/events/delete", { id }, "Deleted")) router.push("/events");
  };

  return (
    <>
      <PageHeader
        back={
          <Link href="/events" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" /> All events
          </Link>
        }
        eyebrow={e.date ? fmtDate(e.date, true) : "No date set"}
        title={e.name}
        description={
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            {e.venue ? (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5" /> {e.venue}
              </span>
            ) : (
              <button onClick={() => setEditing(true)} className="underline-offset-2 hover:underline">
                Add a venue
              </button>
            )}
            <span>{inc.length} people on the list</span>
            {visitors.length > 0 && (
              <span>
                {visitors.length} visitor{visitors.length === 1 ? "" : "s"}
              </span>
            )}
          </span>
        }
        actions={
          <>
            <Button variant="destructive-ghost" size="icon" onClick={remove} title="Delete event" aria-label="Delete event">
              <Trash2 />
            </Button>
            <a href={`/api/export/event?id=${e.id}`} className={buttonClass("outline")}>
              <Download /> CSV
            </a>
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Pencil /> Edit details
            </Button>
            <Button onClick={() => setQr(true)}>
              <QrCode /> Check-in QR
            </Button>
          </>
        }
      />

      <Card className="mb-6 flex flex-col gap-5 p-5 sm:flex-row sm:items-center">
        <ProgressRing
          size={84}
          stroke={8}
          total={inc.length}
          segments={[
            { value: yes, className: "stroke-success" },
            { value: no, className: "stroke-maroon" },
          ]}
        >
          <span className="text-xl font-semibold tabular-nums">{yes}</span>
        </ProgressRing>
        <div className="grid flex-1 grid-cols-3 gap-px overflow-hidden rounded-lg border bg-border">
          {[
            { l: "Attending", v: yes, d: "bg-success" },
            { l: "Not attending", v: no, d: "bg-maroon" },
            { l: "To confirm", v: unsure, d: "bg-amber" },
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

      <div className="grid items-start gap-6 2xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <div className="mb-3 flex flex-col gap-3 md:flex-row md:items-center">
            <div className="flex-1">
              <Input icon={<Search />} placeholder="Find someone" value={q} onChange={(ev) => setQ(ev.target.value)} />
            </div>
            <Segmented
              size="sm"
              value={show}
              onChange={setShow}
              options={[
                { value: "all", label: "All" },
                { value: "yes", label: "Attending" },
                { value: "no", label: "Not" },
                { value: "unsure", label: "To confirm" },
                { value: "off", label: "Off list" },
              ]}
            />
          </div>
          <Table>
            <thead>
              <tr>
                <Th className="w-12 px-4" title="On the list">
                  On
                </Th>
                <Th>Name</Th>
                <Th className="text-center">Attending</Th>
                <Th className="hidden sm:table-cell">Reason</Th>
              </tr>
            </thead>
            <tbody>
              {shown.map(({ p, en: x }) => {
                const on = !!(x && x.included);
                return (
                  <tr key={p.id} className={cn("transition-colors hover:bg-muted/40", !on && "opacity-45")}>
                    <Td className="px-4">
                      <Checkbox
                        checked={on}
                        onChange={(ev) => update(p.id, { included: ev.target.checked ? 1 : 0 }, ev.target.checked ? "Added to list" : "Removed from list")}
                      />
                    </Td>
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <Avatar name={p.name} className="hidden size-7 text-[10px] sm:grid" />
                        <span className="font-medium whitespace-nowrap">{p.short_name}</span>
                        <PersonLabels p={p} hideChorister />
                        {!!p.is_leader && <Badge variant="maroon">Leader</Badge>}
                      </div>
                    </Td>
                    <Td className="text-center">
                      <span className="relative inline-block">
                        <TickButton value={x?.d1} disabled={!on} onClick={() => update(p.id, { d1: nextTick(x?.d1) })} />
                        {x?.checkin === "self" && x.d1 === 1 && (
                          <span
                            className="absolute -top-1.5 -right-1.5 grid size-4 place-items-center rounded-full bg-amber text-amber-foreground ring-2 ring-card"
                            title="Checked in on their phone"
                          >
                            <Smartphone className="size-2.5" />
                          </span>
                        )}
                      </span>
                    </Td>
                    <Td className="hidden min-w-44 sm:table-cell">
                      <Input
                        key={`${p.id}:${x?.reason ?? ""}`}
                        defaultValue={x?.reason ?? ""}
                        placeholder="Add reason…"
                        disabled={!on}
                        className="h-8 border-transparent bg-transparent text-xs hover:border-input focus-visible:bg-card"
                        onBlur={(ev) => ev.target.value !== (x?.reason ?? "") && update(p.id, { reason: ev.target.value }, "Reason saved")}
                        onKeyDown={(ev) => ev.key === "Enter" && (ev.target as HTMLInputElement).blur()}
                      />
                    </Td>
                  </tr>
                );
              })}
              {!shown.length && (
                <tr>
                  <Td colSpan={4} className="py-10 text-center text-sm text-muted-foreground">
                    No one here.
                  </Td>
                </tr>
              )}
            </tbody>
          </Table>
          <p className="mt-3 text-xs text-muted-foreground">
            Tap a tick to cycle <b>?</b> → <b>✓</b> → <b className="text-maroon">✕</b>. Untick “On” to leave someone off the list.{" "}
            <Smartphone className="inline size-3 align-[-1px]" /> = checked in on their phone.
          </p>
          {visitors.length > 0 && <Visitors visitors={visitors} />}
        </div>

        <Card className="overflow-hidden 2xl:sticky 2xl:top-6">
          <div className="flex items-center gap-3 border-b px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">WhatsApp message</div>
              <div className="text-xs text-muted-foreground">Preview updates as you tick</div>
            </div>
            <Button size="sm" onClick={() => copyText(message)}>
              <Copy /> Copy
            </Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
            <Segmented
              size="sm"
              value={fmt}
              onChange={setFmt}
              options={[
                { value: "ticks", label: "Tick list" },
                { value: "attendance", label: "Attendance" },
              ]}
            />
            <label className="flex items-center gap-2 text-[13px] font-medium">
              Leaders first <Toggle checked={leadersFirst} onChange={setLeadersFirst} label="Leaders first" />
            </label>
          </div>
          <WhatsAppPreview text={message} className="h-[560px]" />
        </Card>
      </div>

      {editing && <EditEvent e={e} onClose={() => setEditing(false)} />}
      {qr && <CheckInQr e={e} onClose={() => setQr(false)} />}
    </>
  );
}

function Visitors({ visitors }: { visitors: Visitor[] }) {
  const { act, confirm } = useData();
  return (
    <Card className="mt-6 overflow-hidden">
      <div className="border-b px-4 py-3">
        <h3 className="text-[15px] font-semibold">Visitors</h3>
        <p className="text-xs text-muted-foreground">Checked in on their phone but not on the list. Add them to People to follow up.</p>
      </div>
      <ul className="divide-y">
        {visitors.map((v) => (
          <li key={v.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <Avatar name={v.name} className="size-8 text-[11px]" />
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{v.name}</div>
              <a href={`tel:${v.phone}`} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                <Phone className="size-3" /> {v.phone}
              </a>
            </div>
            {v.person_id ? (
              <Badge variant="success">Added to People</Badge>
            ) : (
              <>
                <Button size="sm" variant="outline" onClick={() => act("/api/visitors/add-person", { id: v.id }, `${v.name} added to People`)}>
                  <UserPlus /> Add to People
                </Button>
                <Button
                  size="icon-sm"
                  variant="destructive-ghost"
                  aria-label={`Remove ${v.name}`}
                  title="Remove"
                  onClick={async () =>
                    (await confirm({ title: `Remove ${v.name}?`, description: "They'll be taken off this event's visitors.", confirmLabel: "Remove", destructive: true })) &&
                    act("/api/visitors/delete", { id: v.id }, "Removed")
                  }
                >
                  <Trash2 />
                </Button>
              </>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function TickButton({ value, disabled, onClick }: { value: Tick | undefined; disabled: boolean; onClick: () => void }) {
  const style =
    value === 1
      ? "border-foreground bg-foreground text-background"
      : value === 0
        ? "border-maroon/50 bg-maroon/10 text-maroon"
        : "border-dashed border-input text-muted-foreground hover:border-foreground/40 hover:text-foreground";
  const label = value === 1 ? "Attending" : value === 0 ? "Not attending" : "Not confirmed";
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={label}
      aria-label={label}
      className={cn(
        "inline-grid size-8 place-items-center rounded-md border transition-colors disabled:pointer-events-none [&_svg]:size-4 [&_svg]:stroke-[2.5]",
        style,
      )}
    >
      {value === 1 ? <Check /> : value === 0 ? <X /> : <HelpCircle />}
    </button>
  );
}

function EditEvent({ e, onClose }: { e: ChoirEvent; onClose: () => void }) {
  const { S, act } = useData();
  const [v, setV] = useState({ name: e.name, venue: e.venue || "", date: e.date || "" });
  const others = S.events.filter((x) => x.id !== e.id);
  const save = async () => {
    if (await act("/api/events/update", { id: e.id, ...v, name: v.name.trim() || e.name }, "Saved")) onClose();
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title="Edit event"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>Save</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Event name">
          <Combobox
            value={v.name}
            onChange={(name) => setV((x) => ({ ...x, name }))}
            onPick={(name) => setV((x) => (x.venue.trim() ? x : { ...x, venue: lastVenueFor(others, name) ?? "" }))}
            options={eventFieldOptions(others, "name")}
            label="Previous events"
            data-autofocus
          />
        </Field>
        <Field label="Venue">
          <Combobox
            value={v.venue}
            onChange={(venue) => setV((x) => ({ ...x, venue }))}
            options={eventFieldOptions(others, "venue")}
            label="Previous venues"
            icon={<MapPin />}
            placeholder="Redemption City"
          />
        </Field>
        <Field label="Date">
          <DatePicker
            value={v.date}
            onChange={(date) => setV({ ...v, date })}
            clearable
            marked={Object.fromEntries(S.events.filter((x) => x.date && x.id !== e.id).map((x) => [x.date, x.name]))}
            presets={eventPresets()}
          />
        </Field>
      </div>
    </Dialog>
  );
}
