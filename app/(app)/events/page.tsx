"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, CalendarDays, CalendarPlus, MapPin, Mic, Users } from "lucide-react";
import { useData } from "@/components/app-state";
import { useStartRehearsal } from "@/components/rehearsal";
import { Combobox } from "@/components/combobox";
import { DatePicker, eventPresets, nextWeekday, toIso } from "@/components/date-picker";
import { eventFieldOptions, lastVenueFor } from "@/lib/format";
import { Button, Card, CardContent, CardHeader, EmptyState, Field, PageHeader, SectionTitle } from "@/components/ui";
import type { ChoirEvent } from "@/lib/types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export default function EventList() {
  const { S, act } = useData();
  const rehearsal = useStartRehearsal();
  const router = useRouter();
  const [name, setName] = useState("");
  const [venue, setVenue] = useState("");
  const [date, setDate] = useState(() => toIso(nextWeekday(0)));
  const nameOptions = useMemo(() => eventFieldOptions(S.events, "name"), [S.events]);
  const venueOptions = useMemo(() => eventFieldOptions(S.events, "venue"), [S.events]);
  const [err, setErr] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (location.hash === "#new") nameRef.current?.focus();
  }, []);

  const create = async () => {
    if (!name.trim()) {
      setErr("Give the event a name first.");
      nameRef.current?.focus();
      return;
    }
    const r = await act<{ id: number }>("/api/events/create", { name, venue, date }, "Event created");
    if (r) router.push(`/events/${r.id}`);
  };

  const today = todayIso();
  const upcoming = S.events.filter((e) => !e.date || e.date >= today).sort((a, b) => (a.date || "9") .localeCompare(b.date || "9"));
  const past = S.events.filter((e) => e.date && e.date < today);

  return (
    <>
      <PageHeader
        eyebrow="Programmes"
        title="Events"
        description="Attendance lists for services, programmes and rehearsals."
        actions={
          <Button onClick={rehearsal.start}>
            <Mic /> {rehearsal.existing ? "Open today's rehearsal" : "Start rehearsal"}
          </Button>
        }
      />

      <Card id="new" className="mb-10 scroll-mt-24">
        <CardHeader icon={<CalendarPlus />} title="New event" description="Everyone active is added to the list. Tick attendance afterwards." />
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              create();
            }}
            className="grid gap-4 md:grid-cols-[1.3fr_1fr_180px_auto] md:items-start"
          >
            <Field label="Event name" error={err}>
              <Combobox
                ref={nameRef}
                value={name}
                onChange={(v) => (setName(v), setErr(""))}
                onPick={(v) => !venue.trim() && setVenue(lastVenueFor(S.events, v) ?? "")}
                options={nameOptions}
                label="Previous events"
                placeholder="Holy Ghost Service"
                invalid={!!err}
              />
            </Field>
            <Field label="Venue" hint="Optional">
              <Combobox value={venue} onChange={setVenue} options={venueOptions} label="Previous venues" icon={<MapPin />} placeholder="Redemption City" />
            </Field>
            <Field label="Date">
              <DatePicker
                value={date}
                onChange={setDate}
                clearable
                placeholder="Pick a date"
                marked={Object.fromEntries(S.events.filter((e) => e.date).map((e) => [e.date, e.name]))}
                presets={eventPresets()}
              />
            </Field>
            <Button type="submit" className="md:mt-[26px]">
              <CalendarPlus /> Create
            </Button>
          </form>
        </CardContent>
      </Card>

      {S.events.length ? (
        <div className="space-y-10">
          {upcoming.length > 0 && (
            <section>
              <SectionTitle>Upcoming</SectionTitle>
              <EventGrid events={upcoming} />
            </section>
          )}
          {past.length > 0 && (
            <section>
              <SectionTitle>Past</SectionTitle>
              <EventGrid events={past} />
            </section>
          )}
        </div>
      ) : (
        <EmptyState icon={<CalendarDays />} title="No events yet" description="Create one above to start an attendance list." />
      )}
    </>
  );
}

function EventGrid({ events }: { events: ChoirEvent[] }) {
  const { S } = useData();
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {events.map((e) => {
        const en = S.entries.filter((x) => x.event_id === e.id && x.included);
        const yes = en.filter((x) => x.d1 === 1).length;
        const unsure = en.filter((x) => x.d1 == null).length;
        const [y, m, d] = (e.date || "").split("-").map(Number);
        return (
          <Link key={e.id} href={`/events/${e.id}`} className="group block">
            <Card className="h-full p-5 transition-colors group-hover:border-foreground/25">
              <div className="flex items-start gap-4">
                <div className="flex w-14 shrink-0 flex-col items-center rounded-lg border py-1.5">
                  {e.date ? (
                    <>
                      <span className="text-[10px] font-medium text-maroon uppercase">{MONTHS[m - 1]}</span>
                      <span className="text-xl leading-tight font-semibold tabular-nums">{d}</span>
                      <span className="text-[10px] text-muted-foreground">{WEEKDAYS[new Date(y, m - 1, d).getDay()]}</span>
                    </>
                  ) : (
                    <span className="py-2 text-[10px] text-muted-foreground">No date</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="leading-snug font-semibold">{e.name}</h3>
                    <ArrowUpRight className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
                  </div>
                  {e.venue && (
                    <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                      <MapPin className="size-3.5" /> {e.venue}
                    </div>
                  )}
                  <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                    <Users className="size-3.5" /> {en.length} on the list
                  </div>
                </div>
              </div>
              <div className="mt-5 border-t pt-4">
                <div className="mb-1.5 flex items-baseline justify-between">
                  <span className="text-[13px] text-muted-foreground">Attending</span>
                  <span className="text-lg font-semibold tabular-nums">{yes}</span>
                </div>
                <div className="flex h-1 overflow-hidden rounded-full bg-muted">
                  <div className="bg-foreground" style={{ width: `${(yes / (en.length || 1)) * 100}%` }} />
                  <div className="bg-amber/60" style={{ width: `${(unsure / (en.length || 1)) * 100}%` }} />
                </div>
                {unsure > 0 && <div className="mt-1 text-[11px] text-muted-foreground">{unsure} to confirm</div>}
              </div>
            </Card>
          </Link>
        );
      })}
    </div>
  );
}
