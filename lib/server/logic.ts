import "server-only";
import type { Db } from "mongodb";
import { DEFAULT_VENUE } from "@/lib/types";
import { COLLECTIONS, Doc, EXCLUDED, PEOPLE_DEFAULTS, PEOPLE_FIELDS, find, insert, migrate, nextId, out, wipe } from "./db";

export class UserError extends Error {}
export class NotFound extends Error {}


const digits = (s: string | null | undefined) => (s || "").replace(/\D/g, "");
const nkey = (v: number | null | undefined) => (v == null ? Number.POSITIVE_INFINITY : v);
const cmp = (a: string | number, b: string | number) => (a < b ? -1 : a > b ? 1 : 0);

// ---------- reads ----------
export async function getState(db: Db) {
  const s: Doc = (await db.collection<Doc>("settings").findOne({ _id: "settings" })) || {};
  delete s._id;
  const people = (await find(db, "people")).sort(
    (a, b) => cmp(a.type, b.type) || nkey(a.sort_order) - nkey(b.sort_order) || cmp(a.name, b.name),
  );
  const sessions = (await find(db, "sessions")).sort((a, b) => cmp(b.date, a.date) || b.id - a.id);
  const assignments = (await find(db, "assignments")).sort((a, b) => a.id - b.id);
  const events = (await find(db, "events")).sort((a, b) => cmp(b.date || "", a.date || "") || b.id - a.id);
  // Device ids stay on the server: they're only used to stop one phone checking in several people.
  const entries = await db.collection("entries").find({}, { projection: { _id: 0, device: 0 } }).toArray();
  const labels = (await find(db, "labels")).sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.id - b.id);
  const visitors = (await db.collection<Doc>("visitors").find({}, { projection: { device: 0 } }).toArray())
    .map(out)
    .sort((a, b) => cmp(a.at || "", b.at || ""));
  return { settings: s, people, sessions, assignments, events, entries, labels, visitors };
}

// ---------- randomizer ----------
/** Seeded-or-not RNG helpers. */
const rand = Math.random;
function shuffle<T>(arr: T[]) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}
const choice = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];

/**
 * Spread every active non-leader (choristers and volunteers) across the callers.
 * Rules, strongest first: balanced group sizes; nobody gets the caller they had last session;
 * volunteers aren't called by the person who recruited them; people sharing a phone number
 * stay together; volunteers are spread evenly.
 */
export async function randomize(db: Db, sid: number) {
  const people = await find(db, "people");
  const callers = people
    .filter((p) => p.is_caller && !EXCLUDED.includes(p.status))
    .sort((a, b) => nkey(a.caller_order) - nkey(b.caller_order) || cmp(a.name, b.name));
  if (!callers.length) throw new UserError("No callers are set up yet. Tick 'Caller' on at least one person.");
  const cur = await db.collection<Doc>("sessions").findOne({ _id: sid });
  if (!cur) throw new NotFound("Session not found");
  if (cur.locked) throw new UserError("This week's groups are locked. Unlock them first to reshuffle.");
  // People added to a group by hand stay where they were put; only the rest are shuffled.
  const kept = new Set((await find(db, "assignments", { session_id: sid, manual: true })).map((a) => a.person_id as number));
  const pool = people.filter((p) => !p.is_leader && !p.is_caller && !p.no_calls && !EXCLUDED.includes(p.status) && !kept.has(p.id));
  const earlier = (await find(db, "sessions")).filter(
    (s) => s.id !== sid && (s.date < cur.date || (s.date === cur.date && s.id < sid)),
  );
  const last = new Map<number, number>();
  if (earlier.length) {
    const prev = earlier.reduce((m, s) => (s.date > m.date || (s.date === m.date && s.id > m.id) ? s : m));
    for (const a of await find(db, "assignments", { session_id: prev.id })) last.set(a.person_id, a.caller_id);
  }

  const byPhone = new Map<string, Doc[]>();
  const units: Doc[][] = [];
  for (const p of pool) {
    const d = digits(p.phone);
    if (d.length >= 10) byPhone.set(d, [...(byPhone.get(d) || []), p]);
    else units.push([p]);
  }
  units.push(...byPhone.values());

  const n = pool.length;
  const k = callers.length;
  const conflict = (c: Doc, unit: Doc[]) => unit.some((p) => last.get(p.id) === c.id || p.recruited_by === c.id);

  let best: Map<number, Doc[]> | null = null;
  for (const [slack, strict, tries] of [
    [0, true, 3000],
    [1, true, 3000],
    [1, false, 2000],
  ] as [number, boolean, number][]) {
    for (let t = 0; t < tries && !best; t++) {
      const sizes = Array.from({ length: k }, (_, i) => Math.floor(n / k) + (i < n % k ? 1 : 0));
      shuffle(sizes);
      const cap = new Map(callers.map((c, i) => [c.id as number, sizes[i] + slack]));
      const got = new Map<number, Doc[]>(callers.map((c) => [c.id, []]));
      const room = (c: Doc) => cap.get(c.id)! - got.get(c.id)!.length;
      const order = units.slice();
      shuffle(order);
      order.sort((a, b) => b.length - a.length);
      let ok = true;
      for (const u of order) {
        let opts = callers.filter((c) => room(c) >= u.length && !(strict && conflict(c, u)));
        if (!opts.length) {
          ok = false;
          break;
        }
        if (u.some((p) => p.type === "volunteer")) {
          const vc = (c: Doc) => got.get(c.id)!.filter((p) => p.type === "volunteer").length;
          const low = Math.min(...opts.map(vc));
          opts = opts.filter((c) => vc(c) === low);
        } else {
          const most = Math.max(...opts.map(room));
          opts = opts.filter((c) => room(c) === most);
        }
        got.get(choice(opts).id)!.push(...u);
      }
      if (ok) best = got;
    }
    if (best) break;
  }
  if (!best) throw new UserError("Couldn't split the list fairly. Try again.");
  await db.collection("assignments").deleteMany({ session_id: sid, manual: { $ne: true } });
  for (const [cid, members] of best) {
    for (const p of members) {
      await insert(db, "assignments", { session_id: sid, caller_id: cid, person_id: p.id, outcome: "", note: "" });
    }
  }
}

// ---------- CSV exports ----------
function toCsv(header: string[], rows: unknown[][]) {
  const cell = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
const tick = (v: unknown) => (v === 1 ? "Yes" : v === 0 ? "No" : "");

export async function exportCsv(db: Db, kind: string, params: URLSearchParams): Promise<[string, string]> {
  const people = new Map((await find(db, "people")).map((p) => [p.id as number, p]));
  if (kind === "people") {
    const labelNames = new Map((await find(db, "labels")).map((l) => [l.id as number, l.name as string]));
    const cols = ["id", ...PEOPLE_FIELDS];
    const rows = [...people.values()]
      .sort((a, b) => cmp(a.type, b.type) || nkey(a.sort_order) - nkey(b.sort_order))
      .map((p) =>
        cols.map((c) =>
          c === "recruited_by"
            ? people.get(p.recruited_by)?.name || ""
            : c === "labels"
              ? (p.labels || []).map((id: number) => labelNames.get(id)).filter(Boolean).join("; ")
              : p[c],
        ),
      );
    return ["choir-people.csv", toCsv(cols, rows)];
  }
  if (kind === "session") {
    const sid = Number(params.get("id"));
    const s = await db.collection<Doc>("sessions").findOne({ _id: sid });
    if (!s) throw new NotFound("Session not found");
    const rows = (await find(db, "assignments", { session_id: sid }))
      .sort((a, b) => a.caller_id - b.caller_id || a.id - b.id)
      .map((a) => {
        const p = people.get(a.person_id)!;
        return [people.get(a.caller_id)?.short_name, p?.name, p?.phone, p?.type, a.outcome, a.note];
      });
    return [`care-${s.date}.csv`, toCsv(["Caller", "Name", "Phone", "Type", "Outcome", "Note"], rows)];
  }
  if (kind === "event") {
    const eid = Number(params.get("id"));
    const e = await db.collection<Doc>("events").findOne({ _id: eid });
    if (!e) throw new NotFound("Event not found");
    const labelNames = new Map((await find(db, "labels")).map((l) => [l.id as number, l.name as string]));
    const rows = (await db.collection<Doc>("entries").find({ event_id: eid, included: 1 }).toArray())
      .map((x) => {
        const p = people.get(x.person_id);
        const labels = (p?.labels || []).map((id: number) => labelNames.get(id)).filter(Boolean).join("; ");
        return [p?.name, labels, p?.phone, tick(x.d1), x.checkin === "self" ? "Own phone" : x.checkin === "admin" ? "Admin" : "", x.reason || ""];
      })
      .sort((a, b) => cmp(String(a[1]), String(b[1])));
    for (const v of await db.collection<Doc>("visitors").find({ event_id: eid, person_id: { $exists: false } }).toArray())
      rows.push([v.name, "Visitor", v.phone, "Yes", "Own phone", ""]);
    const slug = String(e.name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `event-${eid}`;
    return [`${slug}${e.date ? "-" + e.date : ""}.csv`, toCsv(["Name", "Labels", "Phone", "Attending", "Checked in by", "Reason"], rows)];
  }
  if (kind === "calllog") {
    const sessions = new Map((await find(db, "sessions")).map((s) => [s.id as number, s]));
    const rows = (await find(db, "assignments"))
      .filter((a) => sessions.has(a.session_id))
      .sort((a, b) => a.session_id - b.session_id || a.id - b.id)
      .map((a) => [
        sessions.get(a.session_id)!.date,
        people.get(a.caller_id)?.short_name,
        people.get(a.person_id)?.name,
        a.outcome,
        a.note,
      ]);
    return ["call-log.csv", toCsv(["Date", "Caller", "Name", "Outcome", "Note"], rows)];
  }
  throw new NotFound(kind);
}

// ---------- backup / restore ----------
export async function backupJson(db: Db) {
  const data: Doc = { app: "choir-care", exported: new Date().toISOString().slice(0, 19) };
  for (const c of COLLECTIONS) {
    data[c] = await db
      .collection(c)
      .find({}, c === "entries" ? { projection: { _id: 0 } } : {})
      .toArray();
  }
  return JSON.stringify(data, null, 1);
}

export async function restoreJson(db: Db, data: Doc) {
  if (data?.app !== "choir-care") throw new UserError("That file isn't a GPC Opic Choir backup.");
  await wipe(db);
  for (const c of COLLECTIONS) {
    if (Array.isArray(data[c]) && data[c].length) await db.collection<Doc>(c).insertMany(data[c]);
  }
  await migrate(db); // older backups predate labels / single-day events
}

// ---------- activity log ----------
export type Category = "people" | "care" | "events" | "labels" | "settings";
export type Log = (category: Category, text: string) => Promise<void>;

export function makeLog(db: Db, action: string): Log {
  return async (category, text) => {
    await db
      .collection<Doc>("activity")
      .insertOne({ _id: await nextId(db, "activity"), at: new Date().toISOString(), category, action, text } as Doc as never);
  };
}

export async function getActivity(db: Db, limit: number, before?: number) {
  const q: Doc = before ? { _id: { $lt: before } } : {};
  const docs = await db.collection<Doc>("activity").find(q).sort({ _id: -1 }).limit(limit).toArray();
  return docs.map(({ _id, ...rest }) => ({ id: _id, ...rest }));
}

// ---------- naming helpers (for log messages) ----------
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (iso: string) => {
  const [y, m, d] = String(iso || "").split("-").map(Number);
  return y ? `${d} ${MONTHS[m - 1]} ${y}` : "undated";
};
const quote = (t: string) => `“${t.length > 60 ? t.slice(0, 57) + "…" : t}”`;
const one = (db: Db, coll: string, id: unknown) => db.collection<Doc>(coll).findOne({ _id: Number(id) });
const personName = async (db: Db, id: unknown) => (await one(db, "people", id))?.name ?? "someone";
const weekName = (s: Doc | null) => (s ? `${s.label || "Care Tuesday"} ${day(s.date)}` : "a week");
const OUTCOME_TEXT: Record<string, string> = {
  reached: "Reached",
  no_answer: "No answer",
  switched_off: "Switched off",
  wrong_number: "Wrong number",
  call_back: "Call back",
};
const FIELD_TEXT: Record<string, string> = {
  name: "name",
  short_name: "short name",
  phone: "phone",
  roles: "roles",
  is_leader: "leader",
  leader_rank: "leader order",
  is_caller: "caller",
  caller_order: "caller order",
  voice_part: "voice part",
  gender: "gender",
  dob: "date of birth",
  status: "status",
  recruited_by: "recruited by",
  sort_order: "list position",
  notes: "notes",
  labels: "labels",
  no_calls: "calling list",
};

// ---------- people ----------
/** "yyyy-mm-dd" or "--mm-dd" (year unknown); 29 Feb is allowed without a year. */
function validDob(s: string) {
  const m = /^(\d{4}|-)-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const y = m[1] === "-" ? 2000 : Number(m[1]);
  const d = new Date(y, Number(m[2]) - 1, Number(m[3]));
  return d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) && (m[1] === "-" || d <= new Date());
}
const NUM_FIELDS = ["leader_rank", "caller_order", "recruited_by", "sort_order"];
function cleanPerson(body: Doc) {
  const data: Doc = {};
  for (const f of PEOPLE_FIELDS) {
    if (!(f in body)) continue;
    let v = body[f];
    if (f === "is_leader" || f === "is_caller" || f === "no_calls") v = v ? 1 : 0;
    else if (f === "labels") v = Array.isArray(v) ? [...new Set(v.map(Number).filter(Number.isFinite))] : [];
    else if (NUM_FIELDS.includes(f)) {
      const s = String(v ?? "").trim();
      v = s === "" || s === "None" || s === "null" ? null : parseInt(s, 10);
      if (Number.isNaN(v)) v = null;
    } else v = String(v ?? "").trim();
    if (f === "dob" && v && !validDob(v)) throw new UserError("Date of birth isn't a real date.");
    data[f] = v;
  }
  if ("name" in data && !data.name) throw new UserError("Name is required.");
  return data;
}

/** "type" (chorister/volunteer) is derived from the system labels so older logic keeps working. */
async function withType(db: Db, data: Doc) {
  if (!("labels" in data)) return data;
  const sys = await db.collection<Doc>("labels").find({ system: { $in: ["chorister", "volunteer"] } }).toArray();
  const idOf = (k: string) => sys.find((l) => l.system === k)?._id;
  data.type = data.labels.includes(idOf("chorister")) ? "chorister" : data.labels.includes(idOf("volunteer")) ? "volunteer" : "chorister";
  return data;
}

async function labelNames(db: Db, ids: number[]) {
  if (!ids?.length) return [];
  const ls = await db.collection<Doc>("labels").find({ _id: { $in: ids } }).toArray();
  return ids.map((id) => ls.find((l) => l._id === id)?.name).filter(Boolean) as string[];
}

async function createPerson(db: Db, data: Doc) {
  if (!data.short_name && data.name) data.short_name = data.name;
  if (data.sort_order == null) {
    const same = await db.collection<Doc>("people").find({ type: data.type || "chorister" }).toArray();
    data.sort_order = Math.max(0, ...same.map((p) => p.sort_order || 0)) + 1;
  }
  return insert(db, "people", { ...PEOPLE_DEFAULTS, ...data });
}

// ---------- writes ----------
type Handler = (db: Db, body: Doc, log: Log) => Promise<Doc>;

export const actions: Record<string, Handler> = {
  "people/save": async (db, body, log) => {
    const data = await withType(db, cleanPerson(body));
    if (!data.short_name && data.name) data.short_name = data.name;
    if (body.id) {
      const before = await one(db, "people", body.id);
      await db.collection<Doc>("people").updateOne({ _id: Number(body.id) }, { $set: data });
      const changed = Object.keys(data).filter(
        (k) => k !== "type" && FIELD_TEXT[k] && JSON.stringify(before?.[k] ?? null) !== JSON.stringify(data[k] ?? null),
      );
      if (changed.length) {
        let extra = "";
        if (changed.includes("labels")) {
          const old: number[] = before?.labels || [];
          const added = await labelNames(db, data.labels.filter((x: number) => !old.includes(x)));
          const removed = await labelNames(db, old.filter((x) => !data.labels.includes(x)));
          extra = [added.length && `+${added.join(", +")}`, removed.length && `−${removed.join(", −")}`].filter(Boolean).join(" ");
          extra = extra ? ` (${extra})` : "";
        }
        const who = data.name || before?.name;
        if (changed.includes("no_calls"))
          await log("people", data.no_calls ? `Removed ${who} from the calling list` : `Added ${who} back to the calling list`);
        const rest = changed.filter((k) => k !== "no_calls");
        if (rest.length) await log("people", `Updated ${who}: ${rest.map((k) => FIELD_TEXT[k]).join(", ")}${extra}`);
      }
      return { id: Number(body.id) };
    }
    const id = await createPerson(db, data);
    const ls = await labelNames(db, data.labels || []);
    await log("people", `Added ${data.name}${ls.length ? ` (${ls.join(", ")})` : ""}`);
    return { id };
  },
  "people/bulk": async (db, body, log) => {
    const rows: Doc[] = Array.isArray(body.people) ? body.people : [];
    const ids: number[] = [];
    const names: string[] = [];
    for (const r of rows) {
      if (!String(r.name || "").trim()) continue;
      const data = await withType(db, cleanPerson({ status: "New", ...r }));
      ids.push(await createPerson(db, data));
      names.push(data.name);
    }
    if (!ids.length) throw new UserError("Add at least one name.");
    await log("people", `Added ${ids.length} new ${ids.length === 1 ? "member" : "members"}: ${names.join(", ")}`);
    return { ids };
  },
  /** Flip someone on/off the calling list. With session_id, also takes them out of that week if it isn't locked. */
  "people/calls": async (db, body, log) => {
    const p = await one(db, "people", body.id);
    if (!p) throw new NotFound("Person not found");
    const off = !body.include;
    await db.collection<Doc>("people").updateOne({ _id: p._id }, { $set: { no_calls: off ? 1 : 0 } });
    let removedFromWeek = false;
    if (off && body.session_id) {
      const sess = await one(db, "sessions", body.session_id);
      if (sess && !sess.locked) {
        const r = await db.collection("assignments").deleteMany({ session_id: sess._id, person_id: p._id });
        removedFromWeek = r.deletedCount > 0;
      }
    }
    await log(
      "people",
      off
        ? `Removed ${p.name} from the calling list${removedFromWeek ? " (and this week's groups)" : ""}`
        : `Added ${p.name} back to the calling list`,
    );
    return { removedFromWeek };
  },
  "people/delete": async (db, body, log) => {
    const pid = Number(body.id);
    const name = await personName(db, pid);
    await db.collection("assignments").deleteMany({ $or: [{ person_id: pid }, { caller_id: pid }] });
    await db.collection("entries").deleteMany({ person_id: pid });
    await db.collection("people").updateMany({ recruited_by: pid }, { $set: { recruited_by: null } });
    await db.collection<Doc>("people").deleteOne({ _id: pid });
    await db.collection<Doc>("photos").deleteOne({ _id: pid });
    await log("people", `Deleted ${name}`);
    return {};
  },

  /** Set (data: a data: URL for a JPEG/PNG/WebP, up to ~400 KB) or remove (data: null) someone's photo. */
  "people/photo": async (db, body, log) => {
    const p = await one(db, "people", body.id);
    if (!p) throw new NotFound("Person not found");
    const pid = p._id as number;
    if (!body.data) {
      await db.collection<Doc>("photos").deleteOne({ _id: pid });
      await db.collection<Doc>("people").updateOne({ _id: pid }, { $unset: { photo: "" } });
      await log("people", `Removed ${p.name}'s photo`);
      return { photo: null };
    }
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(body.data));
    if (!m) throw new UserError("That photo isn't a JPEG, PNG or WebP image.");
    if (m[2].length > 550_000) throw new UserError("That photo is too large. Try a smaller one.");
    const version = Date.now().toString(36);
    await db.collection<Doc>("photos").replaceOne({ _id: pid }, { _id: pid, type: m[1], data: m[2], at: new Date().toISOString() }, { upsert: true });
    await db.collection<Doc>("people").updateOne({ _id: pid }, { $set: { photo: version } });
    await log("people", `${p.photo ? "Changed" : "Added"} ${p.name}'s photo`);
    return { photo: version };
  },

  // ---------- labels ----------
  "labels/save": async (db, body, log) => {
    const name = String(body.name || "").trim();
    if (!name) throw new UserError("Give the label a name.");
    const color = String(body.color || "gray");
    if (body.id) {
      const before = await one(db, "labels", body.id);
      await db.collection<Doc>("labels").updateOne({ _id: Number(body.id) }, { $set: { name, color } });
      await log("labels", before?.name !== name ? `Renamed label ${before?.name} to ${name}` : `Changed the colour of label ${name}`);
      return { id: Number(body.id) };
    }
    const last = await db.collection<Doc>("labels").find({}).sort({ order: -1 }).limit(1).toArray();
    const id = await insert(db, "labels", { name, color, order: (last[0]?.order ?? 0) + 1 });
    await log("labels", `Created label ${name}`);
    return { id };
  },
  "labels/delete": async (db, body, log) => {
    const l = await one(db, "labels", body.id);
    if (!l) throw new NotFound("Label not found");
    if (l.system) throw new UserError(`“${l.name}” is built in. You can rename it or change its colour, but not delete it.`);
    await db.collection("people").updateMany({ labels: l._id }, { $pull: { labels: l._id } } as Doc);
    await db.collection<Doc>("labels").deleteOne({ _id: l._id });
    await log("labels", `Deleted label ${l.name}`);
    return {};
  },

  // ---------- care ----------
  "sessions/create": async (db, body, log) => {
    const date = String(body.date || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new UserError("Pick a date.");
    const label = String(body.label || "Care Tuesday").trim();
    const sid = await insert(db, "sessions", { date, label });
    try {
      await randomize(db, sid);
    } catch (e) {
      await db.collection<Doc>("sessions").deleteOne({ _id: sid });
      throw e;
    }
    await log("care", `Created draft groups for ${weekName({ date, label })}`);
    return { id: sid };
  },
  "sessions/randomize": async (db, body, log) => {
    await randomize(db, Number(body.id));
    await log("care", `Reshuffled groups for ${weekName(await one(db, "sessions", body.id))}`);
    return {};
  },
  "sessions/lock": async (db, body, log) => {
    const locked = !!body.locked;
    await db
      .collection<Doc>("sessions")
      .updateOne({ _id: Number(body.id) }, { $set: { locked, locked_at: locked ? new Date().toISOString() : null } });
    await log("care", `${locked ? "Saved and locked" : "Unlocked"} groups for ${weekName(await one(db, "sessions", body.id))}`);
    return {};
  },
  "sessions/update": async (db, body, log) => {
    await db.collection<Doc>("sessions").updateOne({ _id: Number(body.id) }, { $set: { date: body.date, label: body.label || "" } });
    await log("care", `Updated ${weekName(await one(db, "sessions", body.id))}`);
    return {};
  },
  "sessions/delete": async (db, body, log) => {
    const s = await one(db, "sessions", body.id);
    await db.collection("assignments").deleteMany({ session_id: Number(body.id) });
    await db.collection<Doc>("sessions").deleteOne({ _id: Number(body.id) });
    await log("care", `Deleted ${weekName(s)}`);
    return {};
  },
  "assignments/update": async (db, body, log) => {
    const changes: Doc = {};
    for (const f of ["caller_id", "outcome", "note"]) if (f in body) changes[f] = body[f];
    const a = await one(db, "assignments", body.id);
    if (!a) throw new NotFound("Assignment not found");
    const sess = await one(db, "sessions", a.session_id);
    if ("caller_id" in changes && sess?.locked) throw new UserError("This week's groups are locked. Unlock them first to move people.");
    await db.collection<Doc>("assignments").updateOne({ _id: Number(body.id) }, { $set: changes });
    const who = await personName(db, a.person_id);
    const wk = weekName(sess);
    if ("caller_id" in changes) await log("care", `Moved ${who} to ${await personName(db, changes.caller_id)}'s group (${wk})`);
    if ("outcome" in changes)
      await log("care", changes.outcome ? `Marked ${who} as ${OUTCOME_TEXT[changes.outcome] ?? changes.outcome} (${wk})` : `Cleared the outcome for ${who} (${wk})`);
    if ("note" in changes && changes.note !== a.note)
      await log("care", changes.note ? `Noted for ${who}: ${quote(changes.note)} (${wk})` : `Removed the note for ${who} (${wk})`);
    return {};
  },
  /** Put someone in a caller's group for a week. manual: true marks it as a by-hand addition (kept on reshuffle). */
  "assignments/add": async (db, body, log) => {
    const sess = await one(db, "sessions", body.session_id);
    if (!sess) throw new NotFound("Session not found");
    const [person, caller] = [await one(db, "people", body.person_id), await one(db, "people", body.caller_id)];
    if (!person || !caller) throw new NotFound("Person not found");
    if (person._id === caller._id) throw new UserError("A caller can't be in their own group.");
    const already = await db.collection<Doc>("assignments").findOne({ session_id: sess._id, person_id: person._id });
    if (already) throw new UserError(`${person.name} is already in ${await personName(db, already.caller_id)}'s group this week.`);
    const manual = !!body.manual;
    const id = await insert(db, "assignments", {
      session_id: sess._id,
      caller_id: caller._id,
      person_id: person._id,
      outcome: "",
      note: "",
      ...(manual ? { manual: true } : {}),
    });
    await log("care", `Added ${person.name} to ${caller.name}'s group${manual ? " by hand" : ""} (${weekName(sess)})`);
    return { id };
  },
  "assignments/delete": async (db, body, log) => {
    const a = await one(db, "assignments", body.id);
    await db.collection<Doc>("assignments").deleteOne({ _id: Number(body.id) });
    if (a) await log("care", `Removed ${await personName(db, a.person_id)} from ${weekName(await one(db, "sessions", a.session_id))}`);
    return {};
  },

  // ---------- events ----------
  "events/create": async (db, body, log) => {
    const name = String(body.name || "").trim();
    if (!name) throw new UserError("Give the event a name.");
    const date = String(body.date || "").trim();
    const venue = String(body.venue || "").trim();
    const eid = await insert(db, "events", { name, date, venue, title: "" });
    const people = await db.collection<Doc>("people").find({ status: { $nin: EXCLUDED } }).toArray();
    if (people.length) {
      await db
        .collection("entries")
        .insertMany(people.map((p) => ({ event_id: eid, person_id: p._id, included: 1, d1: null, d2: null, reason: "" })));
    }
    await log("events", `Created event ${name}${date ? ` on ${day(date)}` : ""}${venue ? ` at ${venue}` : ""}`);
    return { id: eid };
  },
  "events/update": async (db, body, log) => {
    const set: Doc = {};
    for (const k of ["name", "date", "venue"]) if (k in body) set[k] = String(body[k] ?? "").trim();
    await db.collection<Doc>("events").updateOne({ _id: Number(body.id) }, { $set: set });
    await log("events", `Updated event ${set.name || (await one(db, "events", body.id))?.name}`);
    return {};
  },
  /** "Start rehearsal": today's rehearsal at the default venue (opens the existing one if already started). */
  "events/rehearsal": async (db, body, log) => {
    const date = String(body.date || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new UserError("Couldn't tell today's date.");
    const existing = await db.collection<Doc>("events").findOne({ kind: "rehearsal", date });
    if (existing) return { id: existing._id, existing: true };
    const settings: Doc = (await db.collection<Doc>("settings").findOne({ _id: "settings" })) || {};
    const venue = String(settings.default_venue || DEFAULT_VENUE);
    const eid = await insert(db, "events", { name: "Rehearsal", date, venue, title: "", kind: "rehearsal" });
    const people = await db.collection<Doc>("people").find({ status: { $nin: EXCLUDED } }).toArray();
    if (people.length) {
      await db
        .collection("entries")
        .insertMany(people.map((p) => ({ event_id: eid, person_id: p._id, included: 1, d1: null, d2: null, reason: "" })));
    }
    await log("events", `Started rehearsal on ${day(date)} at ${venue}`);
    return { id: eid };
  },
  /** End or reopen self check-in. Ending can mark everyone not checked in as absent (✕). */
  "events/checkin": async (db, body, log) => {
    const e = await one(db, "events", body.id);
    if (!e) throw new NotFound("Event not found");
    const open = !!body.open;
    await db
      .collection<Doc>("events")
      .updateOne({ _id: e._id }, open ? { $unset: { checkin_closed: "", closed_at: "" } } : { $set: { checkin_closed: true, closed_at: new Date().toISOString() } });
    let marked = 0;
    if (!open && body.mark_absent) {
      const r = await db.collection("entries").updateMany({ event_id: e._id, included: 1, d1: null }, { $set: { d1: 0, checkin: null } });
      marked = r.modifiedCount;
    }
    await log("events", open ? `Reopened check-in for ${e.name}` : `Ended check-in for ${e.name}${marked ? ` (${marked} marked absent)` : ""}`);
    return { marked };
  },
  "events/delete": async (db, body, log) => {
    const e = await one(db, "events", body.id);
    await db.collection("entries").deleteMany({ event_id: Number(body.id) });
    await db.collection("visitors").deleteMany({ event_id: Number(body.id) });
    await db.collection<Doc>("events").deleteOne({ _id: Number(body.id) });
    await log("events", `Deleted event ${e?.name ?? ""}`);
    return {};
  },
  "entries/update": async (db, body, log) => {
    const key = { event_id: Number(body.event_id), person_id: Number(body.person_id) };
    const changes: Doc = {};
    for (const f of ["included", "d1", "reason"]) if (f in body) changes[f] = body[f];
    // An admin tick replaces a self check-in; the phone stays linked so it can't check in someone else.
    if ("d1" in changes) {
      changes.checkin = changes.d1 === 1 ? "admin" : null;
      changes.shared = null; // an admin tick settles a shared-phone check-in
    }
    const defaults: Doc = { included: 1, d1: null, d2: null, reason: "" };
    const onInsert = Object.fromEntries(Object.entries(defaults).filter(([k]) => !(k in changes)));
    await db.collection("entries").updateOne(key, { $set: changes, $setOnInsert: onInsert }, { upsert: true });
    const who = await personName(db, body.person_id);
    const ev = (await one(db, "events", body.event_id))?.name ?? "an event";
    if ("included" in changes) await log("events", changes.included ? `Added ${who} to the ${ev} list` : `Removed ${who} from the ${ev} list`);
    if ("d1" in changes)
      await log(
        "events",
        changes.d1 === 1 ? `Marked ${who} attending ${ev}` : changes.d1 === 0 ? `Marked ${who} not attending ${ev}` : `Marked ${who} unconfirmed for ${ev}`,
      );
    if ("reason" in changes) await log("events", changes.reason ? `Reason for ${who} at ${ev}: ${quote(changes.reason)}` : `Cleared the reason for ${who} at ${ev}`);
    return {};
  },

  /** Settle a check-in made on someone else's phone: keep it (✓ stays) or remove it (back to unconfirmed). */
  "entries/review": async (db, body, log) => {
    const key = { event_id: Number(body.event_id), person_id: Number(body.person_id) };
    const keep = !!body.keep;
    await db
      .collection("entries")
      .updateOne(key, { $set: keep ? { shared: null } : { shared: null, d1: null, checkin: null } });
    const who = await personName(db, body.person_id);
    const ev = (await one(db, "events", body.event_id))?.name ?? "an event";
    await log("events", keep ? `Kept ${who}'s shared-phone check-in at ${ev}` : `Removed ${who}'s shared-phone check-in at ${ev}`);
    return {};
  },

  // ---------- visitors (self check-in, not on the list) ----------
  "visitors/keep": async (db, body, log) => {
    const v = await one(db, "visitors", body.id);
    if (!v) throw new NotFound("Visitor not found");
    await db.collection<Doc>("visitors").updateOne({ _id: v._id }, { $set: { shared: null } });
    await log("events", `Kept visitor ${v.name}`);
    return {};
  },
  "visitors/delete": async (db, body, log) => {
    const v = await one(db, "visitors", body.id);
    if (!v) throw new NotFound("Visitor not found");
    await db.collection<Doc>("visitors").deleteOne({ _id: v._id });
    await log("events", `Removed visitor ${v.name}`);
    return {};
  },
  /** Turn a visitor into a person (status New, no labels yet) and tick them present at that event. */
  "visitors/add-person": async (db, body, log) => {
    const v = await one(db, "visitors", body.id);
    if (!v) throw new NotFound("Visitor not found");
    if (v.person_id) return { id: v.person_id };
    const ev = await one(db, "events", v.event_id);
    const pid = await createPerson(db, {
      name: v.name,
      phone: v.phone,
      status: "New",
      labels: [],
      notes: ev ? `First came to ${ev.name}${ev.date ? ` on ${day(ev.date)}` : ""} as a visitor.` : "",
    });
    await db
      .collection("entries")
      .updateOne(
        { event_id: v.event_id, person_id: pid },
        { $set: { included: 1, d1: 1, checkin: "self", device: v.device, shared: null }, $setOnInsert: { d2: null, reason: "" } },
        { upsert: true },
      );
    await db.collection<Doc>("visitors").updateOne({ _id: v._id }, { $set: { person_id: pid, shared: null } });
    await log("people", `Added visitor ${v.name} to People`);
    return { id: pid };
  },

  // ---------- settings ----------
  settings: async (db, body, log) => {
    const set = Object.fromEntries(Object.entries(body).map(([k, v]) => [k, String(v ?? "")]));
    await db.collection<Doc>("settings").updateOne({ _id: "settings" }, { $set: set }, { upsert: true });
    await log("settings", "Updated choir details");
    return {};
  },
  restore: async (db, body, log) => {
    await restoreJson(db, body);
    await log("settings", `Restored a backup${body.exported ? ` from ${String(body.exported).replace("T", " ")}` : ""}`);
    return {};
  },
};
