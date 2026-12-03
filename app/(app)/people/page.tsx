"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import {
  Crown,
  Download,
  LayoutGrid,
  List,
  MessageCircle,
  Phone,
  PhoneCall,
  PhoneOff,
  Plus,
  Search,
  Trash2,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { useData } from "@/components/app-state";
import { LabelPicker } from "@/components/labels";
import { PhotoPicker } from "@/components/photo";
import { Avatar, OutcomeBadge, PersonBadges, VoiceChip } from "@/components/person-badges";
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  Field,
  Input,
  Kbd,
  Mono,
  PageHeader,
  Segmented,
  Select,
  SwitchRow,
  Table,
  Td,
  Textarea,
  Th,
  buttonClass,
  cn,
} from "@/components/ui";
import { byLeader, byOrder, digits, dobParts, fmtDate, fmtDob, isActive, joinDob, waLink } from "@/lib/format";
import { EXCLUDED_STATUSES, type Person } from "@/lib/types";

type Filter = "all" | "leaders" | "callers" | "hold" | "nocalls" | `label:${number}`;

export default function PeoplePage() {
  return (
    <Suspense>
      <People />
    </Suspense>
  );
}

function StatusDot({ status }: { status: string }) {
  if (!status) return <span className="text-xs text-muted-foreground/60">—</span>;
  const c = status === "Active" ? "bg-success" : status === "New" ? "bg-info" : "bg-warning";
  return (
    <span className="inline-flex items-center gap-2 text-[13px]">
      <span className={cn("size-2 rounded-full", c)} />
      {status}
    </span>
  );
}

function People() {
  const { S, P } = useData();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState("");
  const [f, setF] = useState<Filter>("all");
  const [view, setView] = useState<"list" | "grid">("list");

  const editId = params.get("person");
  const isNew = params.get("new") === "1";
  const editing = isNew ? "new" : editId && P[+editId] ? P[+editId] : null;
  const openPerson = (id: number | "new") => router.push(`${pathname}?${id === "new" ? "new=1" : `person=${id}`}`, { scroll: false });
  const closeSheet = () => router.push(pathname, { scroll: false });

  const matches = (p: Person, filter: Filter) => {
    if (filter.startsWith("label:")) return !!p.labels?.includes(Number(filter.slice(6)));
    if (filter === "leaders") return !!p.is_leader;
    if (filter === "callers") return !!p.is_caller;
    if (filter === "hold") return EXCLUDED_STATUSES.includes(p.status);
    if (filter === "nocalls") return !!p.no_calls;
    return true;
  };
  const searched = useMemo(() => {
    const ql = q.toLowerCase();
    return S.people.filter(
      (p) =>
        !ql ||
        `${p.name} ${p.short_name} ${p.phone} ${p.roles} ${p.voice_part}`.toLowerCase().includes(ql) ||
        (digits(q).length > 2 && digits(p.phone).includes(digits(q))),
    );
  }, [S.people, q]);
  const list = searched.filter((p) => matches(p, f)).sort(byOrder);
  const count = (x: Filter) => searched.filter((p) => matches(p, x)).length;

  return (
    <>
      <PageHeader
        eyebrow="Directory"
        title="People"
        description="Every chorister and volunteer, with their voice part, role and who calls them."
        actions={
          <>
            <a href="/api/export/people" className={buttonClass("outline")}>
              <Download /> Export
            </a>
            <Link href="/?add=members" className={buttonClass("outline")}>
              <Users /> Add several
            </Link>
            <Button onClick={() => openPerson("new")}>
              <Plus /> Add person
            </Button>
          </>
        }
      />

      <div className="sticky top-16 z-20 -mx-4 mb-5 flex flex-col gap-3 bg-background px-4 py-3 sm:-mx-6 sm:px-6 lg:top-0 lg:-mx-10 lg:px-10 xl:flex-row xl:items-center">
        <Segmented
          value={f}
          onChange={setF}
          options={[
            { value: "all", label: "Everyone", count: count("all") },
            ...S.labels.map((l) => ({ value: `label:${l.id}` as Filter, label: l.name, count: count(`label:${l.id}`) })),
            { value: "leaders", label: "Leaders", count: count("leaders") },
            { value: "callers", label: "Callers", count: count("callers") },
            { value: "hold", label: "On hold", count: count("hold") },
            { value: "nocalls", label: "Off calling list", count: count("nocalls") },
          ]}
        />
        <div className="flex flex-1 items-center gap-2 xl:justify-end">
          <div className="flex-1 xl:max-w-80">
            <Input
              icon={<Search />}
              placeholder="Search name, phone, role…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              trailing={
                q ? (
                  <button onClick={() => setQ("")} className="grid size-6 place-items-center rounded-full hover:bg-muted" aria-label="Clear">
                    <X className="size-3.5" />
                  </button>
                ) : undefined
              }
            />
          </div>
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: "list", label: <span className="sr-only">List</span>, icon: <List /> },
              { value: "grid", label: <span className="sr-only">Cards</span>, icon: <LayoutGrid /> },
            ]}
          />
        </div>
      </div>

      {!list.length ? (
        <EmptyState icon={<UserRound />} title="No one matches" description="Try a different search or filter." />
      ) : view === "list" ? (
        <Table>
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Phone</Th>
              <Th className="hidden sm:table-cell">Voice</Th>
              <Th className="hidden lg:table-cell">Status</Th>
            </tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr
                key={p.id}
                onClick={() => openPerson(p.id)}
                className={cn("group cursor-pointer transition-colors hover:bg-muted/50", !isActive(p) && "opacity-55")}
              >
                <Td>
                  <div className="flex items-center gap-3">
                    <Avatar name={p.name} person={p} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                        <span>{p.name}</span> <PersonBadges p={p} />
                      </div>
                      {p.roles && <div className="max-w-md truncate text-xs text-muted-foreground">{p.roles}</div>}
                    </div>
                  </div>
                </Td>
                <Td className="whitespace-nowrap text-muted-foreground">
                  <Mono>{p.phone}</Mono>
                </Td>
                <Td className="hidden sm:table-cell">
                  <VoiceChip voice={p.voice_part} />
                </Td>
                <Td className="hidden lg:table-cell">
                  <StatusDot status={p.status} />
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {list.map((p) => (
            <button key={p.id} onClick={() => openPerson(p.id)} className={cn("text-left", !isActive(p) && "opacity-55")}>
              <Card className="group h-full p-5 transition-colors hover:border-foreground/25">
                <div className="flex items-start justify-between">
                  <Avatar name={p.name} person={p} className="size-10 text-xs" />
                  <VoiceChip voice={p.voice_part} />
                </div>
                <div className="mt-3 font-medium">{p.name}</div>
                <div className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{p.roles || "—"}</div>
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <PersonBadges p={p} />
                </div>
                <div className="mt-4 flex items-center gap-2 border-t pt-3 text-[13px] text-muted-foreground">
                  <Phone className="size-3.5" />
                  <Mono>{p.phone}</Mono>
                </div>
              </Card>
            </button>
          ))}
        </div>
      )}

      <p className="mt-4 text-center text-xs text-muted-foreground">
        {list.length} shown · press <Kbd>/</Kbd> to search everything
      </p>

      {editing && <PersonSheet key={editing === "new" ? "new" : editing.id} person={editing === "new" ? null : editing} onClose={closeSheet} />}
    </>
  );
}

function PersonSheet({ person, onClose }: { person: Person | null; onClose: () => void }) {
  const { S, P, act, confirm } = useData();
  const [v, setV] = useState({
    name: person?.name ?? "",
    short_name: person?.short_name ?? "",
    phone: person?.phone ?? "",
    labels: person?.labels ?? S.labels.filter((l) => l.system === "chorister").map((l) => l.id),
    status: person?.status ?? "",
    voice_part: person?.voice_part ?? "",
    gender: person?.gender ?? "",
    dob: person?.dob ?? "",
    roles: person?.roles ?? "",
    recruited_by: person?.recruited_by?.toString() ?? "",
    sort_order: person?.sort_order?.toString() ?? "",
    notes: person?.notes ?? "",
    is_leader: !!person?.is_leader,
    leader_rank: person?.leader_rank?.toString() ?? "",
    is_caller: !!person?.is_caller,
    caller_order: person?.caller_order?.toString() ?? "",
    no_calls: !!person?.no_calls,
  });
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  /** A photo chosen for a new person, uploaded once they're saved. */
  const [pendingPhoto, setPendingPhoto] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const setPhoto = async (data: string | null) => {
    if (!person) return setPendingPhoto(data);
    setPhotoBusy(true);
    await act("/api/people/photo", { id: person.id, data }, data ? "Photo saved" : "Photo removed");
    setPhotoBusy(false);
  };
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });

  const recruiters = S.people.filter((x) => x.is_leader || x.is_caller).sort(byLeader);
  const hist = person
    ? S.assignments
        .filter((a) => a.person_id === person.id)
        .map((a) => ({ a, s: S.sessions.find((s) => s.id === a.session_id) }))
        .filter((x) => x.s)
        .sort((x, y) => y.s!.date.localeCompare(x.s!.date))
    : [];
  const displayName = v.name || "New person";

  const save = async () => {
    if (!v.name.trim()) {
      setErr("Enter a name.");
      return;
    }
    setSaving(true);
    const r = await act<{ id: number }>("/api/people/save", { ...v, id: person?.id, short_name: v.short_name || v.name }, person ? "Changes saved" : `${v.name} added`);
    if (r && !person && pendingPhoto) await act("/api/people/photo", { id: r.id, data: pendingPhoto });
    setSaving(false);
    if (r) onClose();
  };
  const del = async () => {
    if (!person) return;
    const ok = await confirm({
      title: `Delete ${person.name}?`,
      description:
        "This also removes them from every call list and event. To keep their history, set their status to Inactive instead.",
      confirmLabel: "Delete",
      destructive: true,
    });
    if (ok && (await act("/api/people/delete", { id: person.id }, "Deleted"))) onClose();
  };

  return (
    <Dialog
      open
      side="right"
      onClose={onClose}
      header={
        <div className="relative shrink-0 overflow-hidden border-b px-6 pt-6 pb-5">
          <div className="relative flex items-start gap-4">
            <PhotoPicker
              name={displayName}
              person={person}
              pending={pendingPhoto}
              onPick={setPhoto}
              onRemove={() => setPhoto(null)}
              busy={photoBusy}
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-maroon">{person ? "Edit person" : "Add a person"}</div>
              <h2 className="mt-0.5 text-lg leading-tight font-semibold">{displayName}</h2>
              {person?.dob && <div className="mt-0.5 text-xs text-muted-foreground">Born {fmtDob(person.dob)}</div>}
              {person && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <PersonBadges p={person} />
                  {person.voice_part && <VoiceChip voice={person.voice_part} />}
                </div>
              )}
            </div>
            <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close" className="-mt-1 -mr-2">
              <X />
            </Button>
          </div>
          {person?.phone && (
            <div className="relative mt-4 flex gap-2">
              <a href={`tel:${digits(person.phone)}`} className={buttonClass("outline", "sm")}>
                <PhoneCall /> Call
              </a>
              <a href={waLink(person.phone)} target="_blank" rel="noreferrer" className={buttonClass("outline", "sm")}>
                <MessageCircle /> WhatsApp
              </a>
            </div>
          )}
        </div>
      }
      footer={
        <>
          {person && (
            <Button variant="destructive-ghost" onClick={del} className="mr-auto">
              <Trash2 /> Delete
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving}>
            {saving ? "Saving…" : person ? "Save changes" : "Add person"}
          </Button>
        </>
      }
    >
      <div className="space-y-8 py-2">
        <Section title="Basics">
          <Field label="Full name" className="sm:col-span-2" error={err}>
            <Input value={v.name} onChange={(e) => (setErr(""), set("name")(e))} data-autofocus={!person ? true : undefined} aria-invalid={!!err} />
          </Field>
          <Field label="Short name" hint="Used in attendance lists">
            <Input value={v.short_name} onChange={set("short_name")} placeholder={v.name} />
          </Field>
          <Field label="Phone">
            <Input value={v.phone} onChange={set("phone")} placeholder="0803 000 0000" inputMode="tel" className="font-mono" />
          </Field>
          <Field label="Gender">
            <Select value={v.gender} onChange={set("gender")}>
              {["", "Female", "Male"].map((o) => (
                <option key={o} value={o}>
                  {o || "—"}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Date of birth" hint="Year is optional" className="sm:col-span-2">
            <DobInput value={v.dob} onChange={(dob) => setV({ ...v, dob })} />
          </Field>
          <Field label="Status" hint="On hold / Inactive keeps them off lists">
            <Select value={v.status} onChange={set("status")}>
              {["", "Active", "New", "On hold", "Inactive"].map((o) => (
                <option key={o} value={o}>
                  {o || "—"}
                </option>
              ))}
            </Select>
          </Field>
        </Section>

        <Section title="In the choir">
          <div className="sm:col-span-2">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[13px] font-medium text-foreground/85">Labels</span>
              <Link href="/settings#labels" className="text-xs text-muted-foreground hover:text-foreground">
                Manage labels
              </Link>
            </div>
            <LabelPicker value={v.labels} onChange={(labels) => setV({ ...v, labels })} />
            <p className="mt-1.5 text-xs text-muted-foreground">
              A volunteer who joins the choir keeps their volunteer label. Add Chorister too.
            </p>
          </div>
          <div className="sm:col-span-2">
            <span className="mb-1.5 block text-[13px] font-medium text-foreground/85">Voice part</span>
            <div className="flex flex-wrap gap-1.5">
              {["Soprano", "Alto", "Tenor", "Bass", "Instrumentalist"].map((o) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => setV({ ...v, voice_part: v.voice_part === o ? "" : o })}
                  className={cn(
                    "h-8 rounded-md border px-3 text-[13px] font-medium transition-colors",
                    v.voice_part === o ? "border-foreground bg-foreground text-background" : "hover:border-foreground/30 hover:bg-muted/60",
                  )}
                >
                  {o}
                </button>
              ))}
            </div>
          </div>
          <Field label="Role(s)" className="sm:col-span-2">
            <Input value={v.roles} onChange={set("roles")} placeholder="Head of Alto" />
          </Field>
          <Field label="Recruited by" hint="For volunteers">
            <Select value={v.recruited_by} onChange={set("recruited_by")}>
              <option value="">—</option>
              {recruiters.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.short_name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="List position">
            <Input type="number" value={v.sort_order} onChange={set("sort_order")} />
          </Field>
        </Section>

        <section className="space-y-3">
          <SectionLabel>Responsibilities</SectionLabel>
          <SwitchRow
            icon={<Crown />}
            checked={v.is_leader}
            onChange={(x) => setV({ ...v, is_leader: x })}
            label="Leader"
            description="Not on call lists; listed first"
          >
            <Field label="Leader order">
              <Input type="number" value={v.leader_rank} onChange={set("leader_rank")} className="w-32" />
            </Field>
          </SwitchRow>
          <SwitchRow
            icon={<PhoneCall />}
            checked={v.is_caller}
            onChange={(x) => setV({ ...v, is_caller: x })}
            label="Care Tuesday caller"
            description="Gets a group of people to call each week"
          >
            <Field label="Caller order">
              <Input type="number" value={v.caller_order} onChange={set("caller_order")} className="w-32" />
            </Field>
          </SwitchRow>
          <SwitchRow
            icon={<PhoneOff />}
            checked={!v.no_calls}
            onChange={(x) => setV({ ...v, no_calls: !x })}
            label="On the calling list"
            description={
              v.is_leader || v.is_caller
                ? "Leaders and callers are never called, whatever this says"
                : v.no_calls
                  ? "Left out of Care Tuesday shuffles. Still in the choir and on event lists"
                  : "Gets a call on Care Tuesday"
            }
          />
        </section>

        <section>
          <SectionLabel>Notes</SectionLabel>
          <Textarea value={v.notes} onChange={set("notes")} rows={3} placeholder="Anything worth remembering…" />
        </section>

        {hist.length > 0 && (
          <section>
            <SectionLabel>Call history</SectionLabel>
            <ol className="relative space-y-4 border-l pl-5">
              {hist.map(({ a, s }) => (
                <li key={a.id} className="relative">
                  <span className="absolute top-1.5 -left-[25px] size-2 rounded-full bg-foreground" />
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">{fmtDate(s!.date, true)}</span>
                    <OutcomeBadge outcome={a.outcome} />
                  </div>
                  <div className="text-xs text-muted-foreground">Called by {P[a.caller_id]?.short_name ?? "—"}</div>
                  {a.note && <p className="mt-1 rounded-lg bg-muted px-3 py-2 text-[13px]">{a.note}</p>}
                </li>
              ))}
            </ol>
          </section>
        )}
        {person && !hist.length && (
          <Badge variant="outline" className="mx-auto">
            No calls logged yet
          </Badge>
        )}
      </div>
    </Dialog>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h4 className="mb-3 flex items-center gap-2 text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
      {children}
      <span className="h-px flex-1 bg-border" />
    </h4>
  );
}
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <SectionLabel>{title}</SectionLabel>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

const MONTH_NAMES = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleString(undefined, { month: "long" }));

/** Day + month (+ optional year). Stores "yyyy-mm-dd", or "--mm-dd" without a year. */
function DobInput({ value, onChange }: { value: string; onChange: (dob: string) => void }) {
  const [parts, setParts] = useState(() => dobParts(value));
  const update = (p: Partial<typeof parts>) => {
    const next = { ...parts, ...p };
    const max = new Date(Number(next.year) || 2000, Number(next.month) || 1, 0).getDate();
    if (Number(next.day) > max) next.day = String(max);
    setParts(next);
    onChange(joinDob(next.day, next.month, next.year));
  };
  const days = new Date(Number(parts.year) || 2000, Number(parts.month) || 1, 0).getDate();
  return (
    <div className="flex gap-2">
      <Select value={parts.day} onChange={(e) => update({ day: e.target.value })} aria-label="Day" className="w-20">
        <option value="">Day</option>
        {Array.from({ length: parts.month ? days : 31 }, (_, i) => (
          <option key={i} value={i + 1}>
            {i + 1}
          </option>
        ))}
      </Select>
      <Select value={parts.month} onChange={(e) => update({ month: e.target.value })} aria-label="Month" className="flex-1">
        <option value="">Month</option>
        {MONTH_NAMES.map((m, i) => (
          <option key={m} value={i + 1}>
            {m}
          </option>
        ))}
      </Select>
      <Input
        value={parts.year}
        onChange={(e) => update({ year: e.target.value.replace(/\D/g, "").slice(0, 4) })}
        placeholder="Year"
        inputMode="numeric"
        aria-label="Year"
        className="w-24 font-mono"
      />
    </div>
  );
}
