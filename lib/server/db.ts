import "server-only";
import { Db, MongoClient } from "mongodb";
import fs from "node:fs/promises";
import path from "node:path";

// CHOIR_MONGO_URI wins. Vercel's MongoDB Atlas integration sets <PREFIX>_URL; use the prefix "MONGODB".
const MONGO_URI =
  process.env.CHOIR_MONGO_URI || process.env.MONGODB_URL || process.env.MONGODB_URI || "mongodb://127.0.0.1:27017";
const IS_LOCAL = /^mongodb:\/\/(127\.0\.0\.1|localhost)[:/]/.test(MONGO_URI);
/** The connection string without its password, safe to show in error messages. */
const SAFE_URI = MONGO_URI.replace(/\/\/[^@/]*@/, "//***@");
const DB_NAME = process.env.CHOIR_DB || "choir_care";

export const COLLECTIONS = ["settings", "people", "sessions", "assignments", "events", "entries", "labels", "activity", "meta", "counters", "visitors", "photos"] as const;

export const PEOPLE_DEFAULTS = {
  name: "",
  short_name: "",
  phone: "",
  type: "chorister",
  roles: "",
  is_leader: 0,
  leader_rank: null as number | null,
  is_caller: 0,
  caller_order: null as number | null,
  voice_part: "",
  gender: "",
  /** "yyyy-mm-dd", or "--mm-dd" when only the day and month are known. */
  dob: "",
  status: "",
  recruited_by: null as number | null,
  sort_order: null as number | null,
  notes: "",
  labels: [] as number[],
  /** 1 = left off Care Tuesday calling lists (still in the choir, events, etc.). */
  no_calls: 0,
};
export const PEOPLE_FIELDS = Object.keys(PEOPLE_DEFAULTS) as (keyof typeof PEOPLE_DEFAULTS)[];

// Mongo docs use numeric _id values (kept compatible with the original Python app's data).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Doc = { _id?: any; [k: string]: any };

type Cache = { client: MongoClient; ready: Promise<Db> };
const g = globalThis as unknown as { __choirMongo?: Cache };

async function init(client: MongoClient): Promise<Db> {
  await client.connect();
  const db = client.db(DB_NAME);
  await db.collection("assignments").createIndex({ session_id: 1 });
  await db.collection("assignments").createIndex({ person_id: 1 });
  await db.collection("entries").createIndex({ event_id: 1, person_id: 1 }, { unique: true });
  await db.collection("entries").createIndex({ event_id: 1, device: 1 });
  await db.collection("visitors").createIndex({ event_id: 1 });
  if ((await db.collection("people").countDocuments({})) === 0) {
    await loadSeed(db);
  }
  return db;
}

/**
 * One-off data upgrades. Each runs once per database (recorded in meta.migrations) and is safe to re-run.
 *  - labels-v1: turn chorister/volunteer "type" into labels ("Chorister", "AEJ Volunteers").
 *  - events-single-day-v1: events become name + venue + date. A two-day event is split into two events.
 */
export async function migrate(db: Db) {
  const meta = db.collection<Doc>("meta");
  const done: string[] = (await meta.findOne({ _id: "migrations" }))?.done ?? [];
  const mark = (k: string) => meta.updateOne({ _id: "migrations" }, { $addToSet: { done: k } }, { upsert: true });

  if (!done.includes("labels-v1")) {
    const labels = db.collection<Doc>("labels");
    const ensure = async (system: string, name: string, color: string, order: number) =>
      (await labels.findOne({ system }))?._id ?? (await insert(db, "labels", { name, color, system, order }));
    const ch = await ensure("chorister", "Chorister", "gray", 0);
    const vol = await ensure("volunteer", "AEJ Volunteers", "orange", 1);
    for (const p of await db.collection<Doc>("people").find({}).toArray()) {
      if (Array.isArray(p.labels) && p.labels.length) continue;
      await db.collection<Doc>("people").updateOne({ _id: p._id }, { $set: { labels: [p.type === "volunteer" ? vol : ch] } });
    }
    await mark("labels-v1");
  }

  if (!done.includes("events-single-day-v1")) {
    const events = db.collection<Doc>("events");
    for (const e of await events.find({}).toArray()) {
      const set: Doc = { venue: e.venue ?? "" };
      if (e.day2) {
        // Day 2 becomes its own event; its ticks move into the new event's single attendance column.
        const nid = await insert(db, "events", { name: e.day2, venue: "", date: "", title: "" });
        const entries = await db.collection<Doc>("entries").find({ event_id: e._id }).toArray();
        if (entries.length)
          await db.collection("entries").insertMany(
            entries.map((x) => ({ event_id: nid, person_id: x.person_id, included: x.included, d1: x.d2 ?? null, d2: null, reason: x.reason ?? "" })),
          );
        if (e.day1) set.name = e.day1;
      }
      set.day1 = "";
      set.day2 = "";
      await events.updateOne({ _id: e._id }, { $set: set });
    }
    await mark("events-single-day-v1");
  }
}

let migrated: Promise<void> | null = null;

export async function getDb(): Promise<Db> {
  const db = await connect();
  migrated ||= migrate(db).catch((e) => {
    migrated = null;
    throw e;
  });
  await migrated;
  return db;
}

function connect(): Promise<Db> {
  if (!g.__choirMongo) {
    const client = new MongoClient(MONGO_URI, { serverSelectionTimeoutMS: IS_LOCAL ? 3000 : 10000 });
    const ready = init(client).catch((err) => {
      g.__choirMongo = undefined;
      throw new Error(
        IS_LOCAL
          ? `Can't reach MongoDB at ${SAFE_URI}. Start it with: brew services start mongodb-community (${err.message})`
          : `Can't reach the database at ${SAFE_URI}. Check the connection string and Atlas network access (${err.message})`,
      );
    });
    g.__choirMongo = { client, ready };
  }
  return g.__choirMongo.ready;
}

/** Writes run one at a time, like the original app's global lock. */
let chain: Promise<unknown> = Promise.resolve();
export function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn);
  chain = run.catch(() => undefined);
  return run;
}

export async function nextId(db: Db, name: string): Promise<number> {
  const res = await db
    .collection<{ _id: string; seq: number }>("counters")
    .findOneAndUpdate({ _id: name }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: "after" });
  return res!.seq;
}

export async function insert(db: Db, coll: string, doc: Doc): Promise<number> {
  const id = await nextId(db, coll);
  await db.collection<Doc>(coll).insertOne({ ...doc, _id: id } as Doc as never);
  return id;
}

export function out<T = Doc>(doc: Doc): T {
  const { _id, ...rest } = doc;
  return { id: _id, ...rest } as T;
}

export async function find<T = Doc>(db: Db, coll: string, query: Doc = {}): Promise<T[]> {
  const docs = await db.collection<Doc>(coll).find(query).toArray();
  return docs.map((d) => out<T>(d));
}

export async function wipe(db: Db) {
  for (const c of COLLECTIONS) await db.collection<Doc>(c).deleteMany({});
}

export const EXCLUDED = ["Inactive", "On hold"];

export async function loadSeed(db: Db) {
  const file = path.join(process.cwd(), "seed.json");
  let seed: Doc;
  try {
    seed = JSON.parse(await fs.readFile(file, "utf-8"));
  } catch {
    return;
  }
  await db
    .collection<Doc>("settings")
    .replaceOne({ _id: "settings" }, { _id: "settings", ...(seed.settings || {}) }, { upsert: true });
  const ids: Record<string, number> = {};
  for (const p of seed.people) {
    const doc: Doc = { ...PEOPLE_DEFAULTS };
    for (const k of PEOPLE_FIELDS) if (k in p && k !== "recruited_by") doc[k] = p[k];
    ids[p.key] = await insert(db, "people", doc);
  }
  for (const p of seed.people) {
    if (p.recruited_by) {
      await db.collection<Doc>("people").updateOne({ _id: ids[p.key] }, { $set: { recruited_by: ids[p.recruited_by] } });
    }
  }
  for (const s of seed.sessions || []) {
    const sid = await insert(db, "sessions", { date: s.date, label: s.label || "Care Tuesday" });
    const outcomes = s.outcomes || {};
    for (const [caller, members] of Object.entries<string[]>(s.groups)) {
      for (const m of members) {
        const [res, note] = outcomes[m] || ["", ""];
        await insert(db, "assignments", { session_id: sid, caller_id: ids[caller], person_id: ids[m], outcome: res, note });
      }
    }
  }
  for (const e of seed.events || []) {
    const eid = await insert(db, "events", {
      name: e.name,
      date: e.date || "",
      day1: e.day1 || "",
      day2: e.day2 || "",
      title: e.title || "",
    });
    const def = e.default || [null, null, ""];
    for (const p of seed.people) {
      if (EXCLUDED.includes(p.status || "")) continue;
      const [d1, d2, reason] = (e.entries || {})[p.key] || def;
      await db.collection<Doc>("entries").insertOne({ event_id: eid, person_id: ids[p.key], included: 1, d1, d2, reason });
    }
  }
  console.log("Loaded starting data from seed.json into MongoDB");
}
