import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Db } from "mongodb";
import { EXCLUDED, insert, type Doc } from "./db";
import { NotFound, UserError, makeLog } from "./logic";

/*
 * Self check-in.
 *
 * The admin shows a QR code on the event page. Its link carries a code that changes every 30 seconds
 * (an HMAC of the event id and the current 30-second window), so a screenshot forwarded to WhatsApp
 * stops working within a minute. Opening a valid link gives the phone a ticket for that event, valid
 * for 20 minutes, which it uses to search for a name and check in.
 *
 * Each phone keeps a random device id. A phone can check in one person (or one visitor) per event;
 * anyone else on that phone is sent to an admin.
 */

export const CODE_WINDOW_MS = 30_000;
const TICKET_MS = 20 * 60_000;

async function secret(db: Db): Promise<string> {
  const meta = db.collection<Doc>("meta");
  await meta.updateOne({ _id: "checkin" }, { $setOnInsert: { secret: randomBytes(32).toString("hex") } }, { upsert: true });
  return (await meta.findOne({ _id: "checkin" }))!.secret;
}

const sign = (key: string, msg: string, len: number) => createHmac("sha256", key).update(msg).digest("base64url").slice(0, len);

function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** The code for the QR on screen right now, and when it changes. */
export async function currentCode(db: Db, eventId: number) {
  const w = Math.floor(Date.now() / CODE_WINDOW_MS);
  return { code: sign(await secret(db), `code:${eventId}:${w}`, 12), changes_at: (w + 1) * CODE_WINDOW_MS };
}

async function event(db: Db, id: unknown) {
  const e = await db.collection<Doc>("events").findOne({ _id: Number(id) });
  if (!e) throw new NotFound("This event no longer exists.");
  return e;
}

async function eventFromTicket(db: Db, ticket: unknown) {
  const [id, exp, sig] = String(ticket || "").split(".");
  const key = await secret(db);
  if (!id || !exp || !sig || !same(sig, sign(key, `ticket:${id}:${exp}`, 22)) || Number(exp) < Date.now())
    throw new UserError("This check-in has timed out. Scan the code on the screen again.");
  return event(db, id);
}

function deviceId(v: unknown) {
  const d = String(v || "");
  if (!/^[\w-]{8,64}$/.test(d)) throw new UserError("Couldn't identify this phone. Reload the page and try again.");
  return d;
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Who this phone has already checked in for this event (a member or a visitor), if anyone. */
async function deviceUsedBy(db: Db, eventId: number, device: string) {
  const en = await db.collection<Doc>("entries").findOne({ event_id: eventId, device });
  if (en) return { person_id: en.person_id as number, name: (await db.collection<Doc>("people").findOne({ _id: en.person_id }))?.short_name as string };
  const v = await db.collection<Doc>("visitors").findOne({ event_id: eventId, device });
  if (v) return { visitor: true, name: v.name as string };
  return null;
}

const busyPhone = (name: string) =>
  new UserError(`This phone has already checked in ${name || "someone"} for this event. Please ask an admin to mark you present.`);

type Step = (db: Db, body: Doc) => Promise<Doc>;

export const checkinSteps: Record<string, Step> = {
  /** Scanned the QR: check the code, hand out a ticket. */
  open: async (db, body) => {
    const e = await event(db, body.event);
    const key = await secret(db);
    const w = Math.floor(Date.now() / CODE_WINDOW_MS);
    const k = String(body.k || "");
    // Accept the code on screen now or the one just before it (covers slow scans).
    const ok = [w, w - 1].some((x) => same(k, sign(key, `code:${e._id}:${x}`, 12)));
    if (!ok) throw new UserError("This code has expired. Scan the code on the screen again.");
    const exp = Date.now() + TICKET_MS;
    const settings: Doc = (await db.collection<Doc>("settings").findOne({ _id: "settings" })) || {};
    return {
      ticket: `${e._id}.${exp}.${sign(key, `ticket:${e._id}:${exp}`, 22)}`,
      event: { id: e._id, name: e.name, date: e.date || "", venue: e.venue || "" },
      choir: settings.choir_name || "",
    };
  },

  /** Name search: at least 2 letters, at most 8 matches, names only. */
  search: async (db, body) => {
    await eventFromTicket(db, body.ticket);
    const words = fold(String(body.q || "")).split(/\s+/).filter(Boolean);
    if (words.join("").length < 2) return { people: [] };
    const people = await db
      .collection<Doc>("people")
      .find({ status: { $nin: EXCLUDED } }, { projection: { name: 1, short_name: 1 } })
      .toArray();
    const matches = people
      .filter((p) => {
        const tokens = fold(`${p.name} ${p.short_name}`).split(/[\s-]+/);
        return words.every((w) => tokens.some((t) => t.startsWith(w)));
      })
      .sort((a, b) => String(a.name).localeCompare(String(b.name)))
      .slice(0, 8)
      .map((p) => ({ id: p._id, name: p.name }));
    return { people: matches };
  },

  /** A member checks themselves in: ticks them ✓ on the event list. */
  submit: async (db, body) => {
    const e = await eventFromTicket(db, body.ticket);
    const device = deviceId(body.device);
    const p = await db.collection<Doc>("people").findOne({ _id: Number(body.person_id), status: { $nin: EXCLUDED } });
    if (!p) throw new NotFound("We couldn't find that name. Search for yourself again.");
    const key = { event_id: e._id, person_id: p._id };
    const entry = await db.collection<Doc>("entries").findOne(key);
    if (entry?.included && entry.d1 === 1) return { status: "already", id: p._id, name: p.short_name || p.name };
    const used = await deviceUsedBy(db, e._id, device);
    if (used && used.person_id !== p._id) throw busyPhone(used.name);
    await db
      .collection("entries")
      .updateOne(
        key,
        { $set: { included: 1, d1: 1, checkin: "self", device }, $setOnInsert: { d2: null, reason: "" } },
        { upsert: true },
      );
    return { status: "ok", id: p._id, name: p.short_name || p.name };
  },

  /** Someone not on the list: name and phone, shown to admins as a visitor. */
  visitor: async (db, body) => {
    const e = await eventFromTicket(db, body.ticket);
    const device = deviceId(body.device);
    const name = String(body.name || "").trim().replace(/\s+/g, " ").slice(0, 80);
    const phone = String(body.phone || "").trim().slice(0, 30);
    if (name.length < 2) throw new UserError("Please enter your full name.");
    if (phone.replace(/\D/g, "").length < 7) throw new UserError("Please enter a phone number we can reach you on.");
    const used = await deviceUsedBy(db, e._id, device);
    if (used) {
      if (used.visitor && fold(used.name) === fold(name)) return { status: "already", name };
      throw busyPhone(used.name);
    }
    await insert(db, "visitors", { event_id: e._id, name, phone, device, at: new Date().toISOString() });
    await makeLog(db, "checkin/visitor")("events", `Visitor ${name} checked in at ${e.name}`);
    return { status: "ok", name };
  },
};
