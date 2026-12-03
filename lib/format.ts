import { toast } from "sonner";
import {
  EXCLUDED_STATUSES,
  OUTCOMES,
  type AppState,
  type Assignment,
  type ChoirEvent,
  type Entry,
  type Person,
  type Session,
  type Tick,
  type Visitor,
} from "./types";

export const OUT_LABEL = Object.fromEntries(OUTCOMES) as Record<string, string>;
export const NOT_REACHED = ["no_answer", "switched_off", "wrong_number"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function fmtDate(iso: string, long?: boolean) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return long
    ? dt.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" })
    : `${d} ${MONTHS[m - 1]}`;
}

/** Splits a stored date of birth ("yyyy-mm-dd" or "--mm-dd") into parts; year is "" when unknown. */
export function dobParts(dob: string | null | undefined) {
  const m = /^(\d{4}|-)-(\d{2})-(\d{2})$/.exec(dob || "");
  return m ? { year: m[1] === "-" ? "" : m[1], month: String(Number(m[2])), day: String(Number(m[3])) } : { year: "", month: "", day: "" };
}

/** Builds the stored value from day/month/year inputs; "" unless day and month are both set. */
export function joinDob(day: string, month: string, year: string) {
  if (!day || !month) return "";
  const p = (n: string) => n.padStart(2, "0");
  return `${/^\d{4}$/.test(year) ? year : "-"}-${p(month)}-${p(day)}`;
}

/**
 * Reads a typed birthday, day first: "12/3", "12/03/1995", "12-3-1995", "12 Mar", "12 March 1995".
 * Returns the stored value ("yyyy-mm-dd" / "--mm-dd"), "" when blank, or null when it can't be read or isn't a real past date.
 */
export function parseDob(text: string): string | null {
  const s = text.trim().toLowerCase();
  if (!s) return "";
  let m = /^(\d{1,2})\s*[/.-]\s*(\d{1,2})(?:\s*[/.-]\s*(\d{4}))?$/.exec(s);
  let month = m ? Number(m[2]) : 0;
  if (!m) {
    m = /^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,})\.?,?(?:\s+(\d{4}))?$/.exec(s);
    if (!m) return null;
    month = 1 + Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleString("en", { month: "long" }).toLowerCase()).findIndex((n) => n.startsWith(m![2]));
  }
  const day = Number(m[1]);
  const year = m[3] ?? "";
  if (month < 1 || month > 12) return null;
  const d = new Date(Number(year) || 2000, month - 1, day);
  if (d.getMonth() !== month - 1 || d.getDate() !== day || (year && (d > new Date() || Number(year) < 1900))) return null;
  return joinDob(String(day), String(month), year);
}

/** "12 March" or "12 March 1995". */
export function fmtDob(dob: string | null | undefined) {
  const { year, month, day } = dobParts(dob);
  if (!month) return "";
  return `${day} ${new Date(2000, Number(month) - 1, 1).toLocaleString(undefined, { month: "long" })}${year ? ` ${year}` : ""}`;
}

export type Birthday = { p: Person; date: Date; inDays: number; turning: number | null };

/** Active people whose birthday falls within the next `days` days (today = 0), soonest first. 29 Feb is kept on 28 Feb in other years. */
export function upcomingBirthdays(people: Person[], days = 30, from = new Date()): Birthday[] {
  const today = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const on = (y: number, m: number, d: number) => {
    const t = new Date(y, m - 1, d);
    return t.getMonth() === m - 1 ? t : new Date(y, m - 1, d - 1);
  };
  const out: Birthday[] = [];
  for (const p of people) {
    if (!isActive(p)) continue;
    const { year, month, day } = dobParts(p.dob);
    if (!month) continue;
    let date = on(today.getFullYear(), Number(month), Number(day));
    if (date < today) date = on(today.getFullYear() + 1, Number(month), Number(day));
    const inDays = Math.round((date.getTime() - today.getTime()) / 86400000);
    if (inDays <= days) out.push({ p, date, inDays, turning: year ? date.getFullYear() - Number(year) : null });
  }
  return out.sort((a, b) => a.inDays - b.inDays || a.p.name.localeCompare(b.p.name));
}

/** wa.me link for a Nigerian number (0803… → 234803…), with an optional pre-filled message. */
export const waLink = (phone: string, text?: string) => {
  const d = digits(phone);
  return `https://wa.me/${d.startsWith("0") ? "234" + d.slice(1) : d}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
};

export const digits = (s: string | null | undefined) => (s || "").replace(/\D/g, "");
export const isActive = (p: Person) => !EXCLUDED_STATUSES.includes(p.status);
export const isPool = (p: Person) => isActive(p) && !p.is_leader && !p.is_caller && !p.no_calls;
export const callers = (S: AppState) =>
  S.people.filter((p) => p.is_caller && isActive(p)).sort((a, b) => (a.caller_order ?? 999) - (b.caller_order ?? 999));
export const byOrder = (a: Person, b: Person) =>
  (a.type === b.type ? 0 : a.type === "chorister" ? -1 : 1) ||
  (a.sort_order ?? 0) - (b.sort_order ?? 0) ||
  a.name.localeCompare(b.name);
export const byLeader = (a: Person, b: Person) =>
  b.is_leader - a.is_leader ||
  (a.is_leader ? (a.leader_rank ?? 99) - (b.leader_rank ?? 99) : 0) ||
  (a.sort_order ?? 0) - (b.sort_order ?? 0);

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

export function nextTuesday() {
  const d = new Date();
  d.setDate(d.getDate() + ((2 - d.getDay() + 7) % 7 || 7));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const choirSettings = (S: AppState) => ({
  choir: S.settings.choir_name || "Choir",
  church: S.settings.church_name || "",
});

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const t = document.createElement("textarea");
    t.value = text;
    document.body.appendChild(t);
    t.select();
    document.execCommand("copy");
    t.remove();
  }
  toast.success("Copied — paste it into WhatsApp");
}

/* ---------- Care Tuesday ---------- */
export type Group = { n: number; caller: Person; items: Assignment[] };

export function sessionGroups(S: AppState, P: Record<number, Person>, s: Session): Group[] {
  const as = S.assignments.filter((a) => a.session_id === s.id && P[a.person_id] && P[a.caller_id]);
  const ids = [...new Set(as.map((a) => a.caller_id))].sort(
    (a, b) => (P[a].caller_order ?? 999) - (P[b].caller_order ?? 999),
  );
  return ids.map((cid, i) => ({
    n: i + 1,
    caller: P[cid],
    items: as.filter((a) => a.caller_id === cid).sort((x, y) => byOrder(P[x.person_id], P[y.person_id])),
  }));
}

export function careMessage(S: AppState, P: Record<number, Person>, s: Session, g: Group) {
  return [
    `*${choirSettings(S).choir} – ${s.label} (${fmtDate(s.date)})*`,
    `*Group ${g.n} | Caller: ${g.caller.short_name}*`,
    "",
    "Please call and check up on:",
    "",
    ...g.items.map((a, i) => {
      const p = P[a.person_id];
      return `${i + 1}. ${p.name} – ${p.phone}${p.type === "volunteer" ? " 🔸(Volunteer)" : ""}`;
    }),
    "",
    "Thank you and God bless you 🙏",
  ].join("\n");
}

/* ---------- Events ---------- */
export const TICK = (v: Tick | undefined) => (v === 1 ? "✅" : v === 0 ? "❌" : "❔");
export const nextTick = (v: Tick | undefined): Tick => (v === null || v === undefined ? 1 : v === 1 ? 0 : null);
export const shortLabel = (l: string) => (l || "").replace(/\(.*?\)/g, "").trim().toUpperCase();

/** Distinct previous values of an event field, most recent first, with a short "last used" hint. */
export function eventFieldOptions(events: ChoirEvent[], field: "name" | "venue") {
  const sorted = [...events].sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.id - a.id);
  const seen = new Map<string, { value: string; hint?: string; n: number }>();
  for (const e of sorted) {
    const v = (e[field] || "").trim();
    if (!v) continue;
    const k = v.toLowerCase();
    const cur = seen.get(k);
    if (cur) cur.n++;
    else seen.set(k, { value: v, hint: e.date ? fmtDate(e.date) : undefined, n: 1 });
  }
  return [...seen.values()].map(({ value, hint, n }) => ({ value, hint: [n > 1 ? `${n}×` : "", hint ? `last ${hint}` : ""].filter(Boolean).join(" · ") || undefined }));
}

/** Most recent venue used for an event with this name. */
export function lastVenueFor(events: ChoirEvent[], name: string) {
  const k = name.trim().toLowerCase();
  return [...events]
    .filter((e) => e.name.trim().toLowerCase() === k && e.venue)
    .sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.id - a.id)[0]?.venue;
}

/** "Sat, 6 Dec 2026 · Main auditorium" (either part may be missing). */
export const eventWhenWhere = (e: ChoirEvent) => [e.date ? fmtDate(e.date, true) : "", e.venue].filter(Boolean).join(" · ");

export type EventFormat = "ticks" | "attendance";
export type EventRow = { p: Person; en?: Entry };

export function eventMessage(
  S: AppState,
  e: ChoirEvent,
  rowsIn: EventRow[],
  fmt: EventFormat,
  leadersFirst: boolean,
  visitors: Visitor[] = [],
) {
  const { church } = choirSettings(S);
  const rows = rowsIn.filter((r) => r.en && r.en.included) as Required<EventRow>[];
  const sortFn = leadersFirst ? byLeader : (a: Person, b: Person) => (a.sort_order ?? 0) - (b.sort_order ?? 0);
  const ch = rows.filter((r) => r.p.type === "chorister").sort((a, b) => sortFn(a.p, b.p));
  const vol = rows.filter((r) => r.p.type === "volunteer").sort((a, b) => (a.p.sort_order ?? 0) - (b.p.sort_order ?? 0));
  const volName = (S.labels.find((l) => l.system === "volunteer")?.name || "Volunteers").toUpperCase();
  const where = eventWhenWhere(e);
  if (fmt === "ticks") {
    const line = (r: Required<EventRow>, i: number) => `${i + 1}. ${r.p.name} - ${r.p.phone} ${TICK(r.en.d1)}${r.en.reason ? ` (${r.en.reason})` : ""}`;
    const c = ch.filter((r) => r.en.d1 === 1).length;
    const v = vol.filter((r) => r.en.d1 === 1).length;
    const u = rows.filter((r) => r.en.d1 === null || r.en.d1 === undefined).length;
    return [
      `*${e.name.toUpperCase()}*`,
      ...(where ? [`_${where}_`] : []),
      "(Names & Phone numbers · ✅ = attending)",
      "",
      "🔘 *CHORISTERS*",
      ...ch.map(line),
      ...(vol.length ? ["", `🔸 *${volName}*`, ...vol.map(line)] : []),
      "",
      "*SUMMARY*",
      `Attending: ${c} choristers + ${v} volunteers = *${c + v}*${u ? ` (+${u} to confirm)` : ""}`,
      ...(visitors.length ? [`Visitors: ${visitors.length}`] : []),
    ].join("\n");
  }
  const c = ch.filter((r) => r.en.d1 === 1);
  const v = vol.filter((r) => r.en.d1 === 1);
  return [
    `💠${church} Church`,
    ...(where ? [where] : []),
    "",
    `🔘${shortLabel(e.name)} CHOIR ATTENDANCE`,
    ...c.map((r, i) => `${i + 1}. ${r.p.short_name}`),
    ...(v.length ? ["", `🔸${volName}`, ...v.map((r, i) => `${c.length + i + 1}. ${r.p.short_name}`)] : []),
    ...(visitors.length ? ["", "🔹VISITORS", ...visitors.map((x, i) => `${c.length + v.length + i + 1}. ${x.name}`)] : []),
    "",
    `Total - ${c.length + v.length + visitors.length}`,
  ].join("\n");
}
