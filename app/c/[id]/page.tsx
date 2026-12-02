"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CalendarDays, Check, ChevronRight, MapPin, Phone, QrCode, Search, UserPlus, UserRound } from "lucide-react";
import { BrandMark } from "@/components/brand";
import { Button, Card, Field, Input, Spinner, cn } from "@/components/ui";
import { fmtDate } from "@/lib/format";

/*
 * Self check-in page, opened by scanning the QR on the admin's screen (/c/<event>?k=<code>).
 * No sign-in: the code proves you're in the room; this phone remembers who you are for next time.
 */

type Info = { ticket: string; event: { id: number; name: string; date: string; venue: string }; choir: string };
type Match = { id: number; name: string };
type Me = { id: number; name: string };
type Done = { name: string; already: boolean; visitor?: boolean; shared?: boolean };

const ME_KEY = "choir:me";
const DEVICE_KEY = "choir:device";

const store = {
  get<T>(k: string, s: Storage | undefined = globalThis.localStorage): T | null {
    try {
      const v = s?.getItem(k);
      return v ? (JSON.parse(v) as T) : null;
    } catch {
      return null;
    }
  },
  set(k: string, v: unknown, s: Storage | undefined = globalThis.localStorage) {
    try {
      if (v === null) s?.removeItem(k);
      else s?.setItem(k, JSON.stringify(v));
    } catch {}
  },
};

function deviceId() {
  let d = store.get<string>(DEVICE_KEY);
  if (!d) {
    d = typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    store.set(DEVICE_KEY, d);
  }
  return d;
}

async function post<T>(step: string, body: unknown): Promise<T> {
  const r = await fetch(`/api/checkin/${step}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Something went wrong. Try again.");
  return j as T;
}

export default function CheckInPage() {
  const eventId = Number(useParams<{ id: string }>().id);
  const ticketKey = `choir:checkin:${eventId}`;
  const [info, setInfo] = useState<Info | null>(null);
  const [fatal, setFatal] = useState("");
  const [me, setMe] = useState<Me | null>(null);
  const [mode, setMode] = useState<"me" | "search" | "visitor">("search");
  const [done, setDone] = useState<Done | null>(null);

  useEffect(() => {
    const remembered = store.get<Me>(ME_KEY);
    if (remembered) {
      setMe(remembered);
      setMode("me");
    }
    const url = new URL(location.href);
    const k = url.searchParams.get("k");
    if (k) {
      let alive = true;
      post<Info>("open", { event: eventId, k, device: deviceId() })
        .then((i) => {
          store.set(ticketKey, i, sessionStorage);
          // Drop the code from the address bar once it's used; the ticket now covers reloads.
          url.searchParams.delete("k");
          history.replaceState(null, "", url.pathname + url.search);
          if (alive) setInfo(i);
        })
        .catch((e) => {
          const saved = store.get<Info>(ticketKey, sessionStorage);
          if (!alive) return;
          if (saved) setInfo(saved);
          else setFatal(e.message);
        });
      return () => {
        alive = false;
      };
    }
    const saved = store.get<Info>(ticketKey, sessionStorage);
    if (saved) setInfo(saved);
    else setFatal("Scan the QR code on the screen to check in.");
  }, [eventId, ticketKey]);

  const finish = (d: Done, person?: Me) => {
    // Remember the phone's own person, not friends checked in on it.
    if (person && !d.shared) {
      store.set(ME_KEY, person);
      setMe(person);
    }
    setDone(d);
  };

  const onError = useCallback(
    (msg: string) => {
      if (/timed out|expired|has ended/i.test(msg)) {
        store.set(ticketKey, null, sessionStorage);
        setFatal(msg);
      }
    },
    [ticketKey],
  );

  return (
    <main className="min-h-dvh bg-background px-4 pt-8 pb-16">
      <div className="mx-auto w-full max-w-md">
        <header className="mb-6 flex items-center gap-3">
          <BrandMark className="size-11 rounded-xl" />
          <div className="min-w-0 leading-tight">
            <div className="truncate font-display text-lg">{info?.choir || "GPC Opic Choir"}</div>
            <div className="text-xs text-muted-foreground">Attendance check-in</div>
          </div>
        </header>

        {fatal ? (
          <Card className="p-6 text-center">
            <QrCode className="mx-auto mb-3 size-10 text-muted-foreground" />
            <h1 className="text-xl">Can&apos;t check in from here</h1>
            <p className="mt-2 text-sm text-muted-foreground">{fatal}</p>
          </Card>
        ) : !info ? (
          <div className="flex h-48 items-center justify-center gap-2 text-sm text-muted-foreground">
            <Spinner /> Opening check-in…
          </div>
        ) : (
          <>
            <Card className="mb-5 p-5">
              <h1 className="text-2xl leading-tight">{info.event.name}</h1>
              <div className="mt-2 flex flex-col gap-1 text-sm text-muted-foreground">
                {info.event.date && (
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays className="size-4" /> {fmtDate(info.event.date, true)}
                  </span>
                )}
                {info.event.venue && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="size-4" /> {info.event.venue}
                  </span>
                )}
              </div>
            </Card>

            {done ? (
              <DoneCard
                done={done}
                onAnother={() => {
                  setDone(null);
                  setMode("search");
                }}
              />
            ) : mode === "me" && me ? (
              <MeCard
                me={me}
                ticket={info.ticket}
                onDone={finish}
                onError={onError}
                onNotMe={() => {
                  store.set(ME_KEY, null);
                  setMe(null);
                  setMode("search");
                }}
              />
            ) : mode === "visitor" ? (
              <VisitorCard ticket={info.ticket} onDone={finish} onError={onError} onBack={() => setMode("search")} />
            ) : (
              <SearchCard ticket={info.ticket} onDone={finish} onError={onError} onVisitor={() => setMode("visitor")} />
            )}
          </>
        )}
      </div>
    </main>
  );
}

function ErrorText({ children }: { children: ReactNode }) {
  return <p className="mt-3 rounded-lg bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">{children}</p>;
}

function useSubmit(ticket: string, onDone: (d: Done, p?: Me) => void, onError: (m: string) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const checkIn = async (id: number) => {
    setBusy(true);
    setError("");
    try {
      const r = await post<{ status: string; id: number; name: string; shared?: boolean }>("submit", { ticket, person_id: id, device: deviceId() });
      onDone({ name: r.name, already: r.status === "already", shared: r.shared }, { id: r.id, name: r.name });
    } catch (e) {
      const msg = (e as Error).message;
      setError(msg);
      onError(msg);
      setBusy(false);
    }
  };
  return { busy, error, checkIn };
}

function MeCard({
  me,
  ticket,
  onDone,
  onError,
  onNotMe,
}: {
  me: Me;
  ticket: string;
  onDone: (d: Done, p?: Me) => void;
  onError: (m: string) => void;
  onNotMe: () => void;
}) {
  const { busy, error, checkIn } = useSubmit(ticket, onDone, onError);
  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-full bg-muted text-muted-foreground">
          <UserRound className="size-5" />
        </span>
        <div className="min-w-0">
          <div className="text-xs text-muted-foreground">Welcome back</div>
          <div className="truncate text-lg font-semibold">{me.name}</div>
        </div>
      </div>
      <Button className="h-12 w-full text-base" disabled={busy} onClick={() => checkIn(me.id)}>
        {busy ? <Spinner /> : <Check />} Check me in
      </Button>
      {error && <ErrorText>{error}</ErrorText>}
      <button onClick={onNotMe} className="mt-4 w-full text-center text-sm text-muted-foreground underline-offset-2 hover:underline">
        Not {me.name.split(" ")[0]}? Find your name
      </button>
    </Card>
  );
}

function SearchCard({
  ticket,
  onDone,
  onError,
  onVisitor,
}: {
  ticket: string;
  onDone: (d: Done, p?: Me) => void;
  onError: (m: string) => void;
  onVisitor: () => void;
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Match[] | null>(null);
  const [picked, setPicked] = useState<Match | null>(null);
  const { busy, error, checkIn } = useSubmit(ticket, onDone, onError);
  const seq = useRef(0);

  useEffect(() => {
    const n = ++seq.current;
    if (q.replace(/\s/g, "").length < 2) {
      setResults(null);
      return;
    }
    const t = setTimeout(() => {
      post<{ people: Match[] }>("search", { ticket, q, device: deviceId() })
        .then((r) => n === seq.current && setResults(r.people))
        .catch((e) => onError(e.message));
    }, 200);
    return () => clearTimeout(t);
  }, [q, ticket, onError]);

  if (picked)
    return (
      <Card className="p-5">
        <div className="text-sm text-muted-foreground">Check in as</div>
        <div className="mt-0.5 text-xl font-semibold">{picked.name}</div>
        <Button className="mt-4 h-12 w-full text-base" disabled={busy} onClick={() => checkIn(picked.id)}>
          {busy ? <Spinner /> : <Check />} Yes, check me in
        </Button>
        {error && <ErrorText>{error}</ErrorText>}
        <button onClick={() => setPicked(null)} className="mt-4 w-full text-center text-sm text-muted-foreground underline-offset-2 hover:underline">
          That&apos;s not me
        </button>
      </Card>
    );

  return (
    <Card className="p-5">
      <Field label="Find your name">
        <Input
          icon={<Search />}
          placeholder="Type your first or last name"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="search"
          className="h-12 text-base"
        />
      </Field>
      <div className="mt-3">
        {results === null ? (
          <p className="px-1 text-sm text-muted-foreground">Type at least 2 letters.</p>
        ) : results.length === 0 ? (
          <p className="px-1 text-sm text-muted-foreground">No one by that name. Try another spelling, or check in as a visitor below.</p>
        ) : (
          <ul className="divide-y overflow-hidden rounded-lg border">
            {results.map((m) => (
              <li key={m.id}>
                <button onClick={() => setPicked(m)} className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-muted/60">
                  <span className="flex-1 font-medium">{m.name}</span>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <button
        onClick={onVisitor}
        className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg border border-dashed px-3 py-3 text-sm font-medium text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
      >
        <UserPlus className="size-4" /> Not on the list? Check in as a visitor
      </button>
    </Card>
  );
}

function VisitorCard({
  ticket,
  onDone,
  onError,
  onBack,
}: {
  ticket: string;
  onDone: (d: Done) => void;
  onError: (m: string) => void;
  onBack: () => void;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await post<{ status: string; name: string; shared?: boolean }>("visitor", { ticket, name, phone, device: deviceId() });
      onDone({ name: r.name, already: r.status === "already", visitor: true, shared: r.shared });
    } catch (err) {
      const msg = (err as Error).message;
      setError(msg);
      onError(msg);
      setBusy(false);
    }
  };
  return (
    <Card className="p-5">
      <h2 className="text-lg">Visitor check-in</h2>
      <p className="mt-1 text-sm text-muted-foreground">Welcome! Leave your name and number so we can get to know you.</p>
      <form onSubmit={submit} className="mt-4 space-y-4">
        <Field label="Full name">
          <Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" autoCapitalize="words" className="h-12 text-base" />
        </Field>
        <Field label="Phone number">
          <Input
            icon={<Phone />}
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            autoComplete="tel"
            placeholder="0803 000 0000"
            className="h-12 text-base"
          />
        </Field>
        <Button type="submit" className="h-12 w-full text-base" disabled={busy || name.trim().length < 2 || phone.replace(/\D/g, "").length < 7}>
          {busy ? <Spinner /> : <Check />} Check me in
        </Button>
        {error && <ErrorText>{error}</ErrorText>}
      </form>
      <button onClick={onBack} className="mt-4 w-full text-center text-sm text-muted-foreground underline-offset-2 hover:underline">
        Back to name search
      </button>
    </Card>
  );
}

function DoneCard({ done, onAnother }: { done: Done; onAnother: () => void }) {
  const first = done.name.split(" ")[0];
  return (
    <Card className="p-6 text-center">
      <span className={cn("mx-auto mb-4 grid size-16 place-items-center rounded-full bg-success text-white")}>
        <Check className="size-8 stroke-[3]" />
      </span>
      {done.already ? (
        <>
          <h2 className="text-2xl">Already checked in</h2>
          <p className="mt-2 text-muted-foreground">{done.name} is already marked present.</p>
        </>
      ) : done.shared ? (
        <>
          <h2 className="text-2xl">{first} is checked in</h2>
          <p className="mt-2 text-muted-foreground">
            Because this phone has already checked someone in, an admin will confirm {first}&apos;s attendance.
          </p>
        </>
      ) : (
        <>
          <h2 className="text-2xl">You&apos;re checked in</h2>
          <p className="mt-2 text-muted-foreground">
            Thank you, {first}. {done.visitor ? "We're glad you came." : "See you inside."}
          </p>
        </>
      )}
      <button onClick={onAnother} className="mt-5 text-sm text-muted-foreground underline-offset-2 hover:underline">
        Check in someone else
      </button>
    </Card>
  );
}
