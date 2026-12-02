#!/usr/bin/env python3
"""GPC Opic Choir - a small local app for managing choir members, care calls and event lists.

Run:   .venv/bin/python app.py      (or double-click "Start GPC Opic Choir.command")
Open:  http://127.0.0.1:8765

Data lives in the local MongoDB server (mongodb://127.0.0.1:27017), database "choir_care".
Nothing leaves this computer.

Options:
  --no-browser          don't open the browser automatically
  --restore FILE.json   replace all data with a backup downloaded from Settings
  --reseed              wipe the database and load seed.json again
Environment: CHOIR_MONGO_URI, CHOIR_DB, CHOIR_PORT
"""
import csv
import io
import json
import os
import random
import re
import sys
import threading
import webbrowser
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

try:
    from pymongo import MongoClient, ReturnDocument, ASCENDING
    from pymongo.errors import ServerSelectionTimeoutError
except ImportError:
    sys.exit("pymongo isn't installed. Start the app with 'Start GPC Opic Choir.command', or run:\n"
             "  python3 -m venv .venv && .venv/bin/pip install pymongo")

HERE = os.path.dirname(os.path.abspath(__file__))
SEED_PATH = os.path.join(HERE, "seed.json")
INDEX_PATH = os.path.join(HERE, "index.html")
MONGO_URI = os.environ.get("CHOIR_MONGO_URI", "mongodb://127.0.0.1:27017")
DB_NAME = os.environ.get("CHOIR_DB", "choir_care")
HOST, PORT = "127.0.0.1", int(os.environ.get("CHOIR_PORT", "8765"))
LOCK = threading.Lock()

COLLECTIONS = ["settings", "people", "sessions", "assignments", "events", "entries", "counters"]
PEOPLE_DEFAULTS = {"name": "", "short_name": "", "phone": "", "type": "chorister", "roles": "", "is_leader": 0,
                   "leader_rank": None, "is_caller": 0, "caller_order": None, "voice_part": "", "gender": "",
                   "status": "", "recruited_by": None, "sort_order": None, "notes": ""}
PEOPLE_FIELDS = list(PEOPLE_DEFAULTS)
EXCLUDED_STATUSES = ("Inactive", "On hold")

client = MongoClient(MONGO_URI, serverSelectionTimeoutMS=3000)
db = client[DB_NAME]


# ---------- helpers ----------
def next_id(name):
    return db.counters.find_one_and_update({"_id": name}, {"$inc": {"seq": 1}}, upsert=True,
                                           return_document=ReturnDocument.AFTER)["seq"]


def out(doc):
    """Mongo document -> plain dict with an 'id' field (what the browser expects)."""
    d = dict(doc)
    if "_id" in d:
        d["id"] = d.pop("_id")
    return d


def find(coll, query=None):
    return [out(d) for d in db[coll].find(query or {})]


def insert(coll, doc):
    doc = dict(doc)
    doc["_id"] = next_id(coll)
    db[coll].insert_one(doc)
    return doc["_id"]


def digits(phone):
    return re.sub(r"\D", "", phone or "")


def nkey(v):
    return (v is None, v if v is not None else 0)


def ensure_indexes():
    db.assignments.create_index([("session_id", ASCENDING)])
    db.assignments.create_index([("person_id", ASCENDING)])
    db.entries.create_index([("event_id", ASCENDING), ("person_id", ASCENDING)], unique=True)


# ---------- seed / backup ----------
def wipe():
    for c in COLLECTIONS:
        db[c].delete_many({})


def load_seed():
    with open(SEED_PATH, encoding="utf-8") as f:
        seed = json.load(f)
    db.settings.replace_one({"_id": "settings"}, dict({"_id": "settings"}, **seed.get("settings", {})), upsert=True)
    ids = {}
    for p in seed["people"]:
        doc = dict(PEOPLE_DEFAULTS)
        doc.update({k: v for k, v in p.items() if k in PEOPLE_FIELDS and k != "recruited_by"})
        ids[p["key"]] = insert("people", doc)
    for p in seed["people"]:
        if p.get("recruited_by"):
            db.people.update_one({"_id": ids[p["key"]]}, {"$set": {"recruited_by": ids[p["recruited_by"]]}})
    for s in seed.get("sessions", []):
        sid = insert("sessions", {"date": s["date"], "label": s.get("label", "Care Tuesday")})
        outcomes = s.get("outcomes", {})
        for caller, members in s["groups"].items():
            for m in members:
                res, note = outcomes.get(m, ["", ""])
                insert("assignments", {"session_id": sid, "caller_id": ids[caller], "person_id": ids[m], "outcome": res, "note": note})
    for e in seed.get("events", []):
        eid = insert("events", {"name": e["name"], "date": e.get("date", ""), "day1": e.get("day1", ""),
                                "day2": e.get("day2", ""), "title": e.get("title", "")})
        default = e.get("default", [None, None, ""])
        for p in seed["people"]:
            if p.get("status", "") in EXCLUDED_STATUSES:
                continue
            d1, d2, reason = e.get("entries", {}).get(p["key"], default)
            db.entries.insert_one({"event_id": eid, "person_id": ids[p["key"]], "included": 1, "d1": d1, "d2": d2, "reason": reason})


def backup_json():
    data = {"app": "choir-care", "exported": datetime.now().isoformat(timespec="seconds")}
    for c in COLLECTIONS:
        data[c] = list(db[c].find({}, {"_id": 0} if c == "entries" else None))
    return json.dumps(data, ensure_ascii=False, indent=1).encode("utf-8")


def restore_json(path):
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    if data.get("app") != "choir-care":
        sys.exit("That file isn't a GPC Opic Choir backup.")
    wipe()
    for c in COLLECTIONS:
        if data.get(c):
            db[c].insert_many(data[c])
    print("Restored backup from %s" % data.get("exported", "?"))


def init_db():
    try:
        client.admin.command("ping")
    except ServerSelectionTimeoutError:
        sys.exit("Can't reach MongoDB at %s.\nStart it with:  brew services start mongodb-community" % MONGO_URI)
    if "--restore" in sys.argv:
        restore_json(sys.argv[sys.argv.index("--restore") + 1])
    elif "--reseed" in sys.argv:
        wipe()
    ensure_indexes()
    if db.people.count_documents({}) == 0 and os.path.exists(SEED_PATH):
        load_seed()
        print("Loaded starting data from seed.json into MongoDB database '%s'" % DB_NAME)


# ---------- reads ----------
def state():
    s = db.settings.find_one({"_id": "settings"}) or {}
    s.pop("_id", None)
    people = sorted(find("people"), key=lambda p: (p["type"], nkey(p.get("sort_order")), p["name"]))
    return {
        "settings": s,
        "people": people,
        "sessions": sorted(find("sessions"), key=lambda x: (x["date"], x["id"]), reverse=True),
        "assignments": sorted(find("assignments"), key=lambda x: x["id"]),
        "events": sorted(find("events"), key=lambda x: x["id"], reverse=True),
        "entries": list(db.entries.find({}, {"_id": 0})),
    }


# ---------- randomizer ----------
def randomize(sid, seed=None):
    """Spread every active non-leader (choristers and volunteers) across the callers.

    Rules, strongest first: balanced group sizes; nobody gets the caller they had last session;
    volunteers aren't called by the person who recruited them; people sharing a phone number
    stay together; volunteers are spread evenly.
    """
    rng = random.Random(seed)
    people = find("people")
    callers = sorted([p for p in people if p["is_caller"] and p["status"] not in EXCLUDED_STATUSES],
                     key=lambda p: (nkey(p.get("caller_order")), p["name"]))
    if not callers:
        raise ValueError("No callers are set up yet. Tick 'Caller' on at least one person.")
    pool = [p for p in people if not p["is_leader"] and not p["is_caller"] and p["status"] not in EXCLUDED_STATUSES]
    cur = db.sessions.find_one({"_id": sid})
    earlier = [s for s in find("sessions") if s["id"] != sid and (s["date"], s["id"]) < (cur["date"], sid)]
    last = {}
    if earlier:
        prev = max(earlier, key=lambda s: (s["date"], s["id"]))
        last = {a["person_id"]: a["caller_id"] for a in find("assignments", {"session_id": prev["id"]})}

    by_phone, units = {}, []
    for p in pool:
        d = digits(p["phone"])
        if len(d) >= 10:
            by_phone.setdefault(d, []).append(p)
        else:
            units.append([p])
    units += list(by_phone.values())

    n, k = len(pool), len(callers)

    def conflict(c, unit):
        return any(last.get(p["id"]) == c["id"] or p["recruited_by"] == c["id"] for p in unit)

    best = None
    for slack, strict, tries in [(0, True, 3000), (1, True, 3000), (1, False, 2000)]:
        for _ in range(tries):
            sizes = [n // k + (1 if i < n % k else 0) for i in range(k)]
            rng.shuffle(sizes)
            cap = {c["id"]: s + slack for c, s in zip(callers, sizes)}
            got = {c["id"]: [] for c in callers}
            order = units[:]
            rng.shuffle(order)
            order.sort(key=len, reverse=True)
            ok = True
            for u in order:
                opts = [c for c in callers if cap[c["id"]] - len(got[c["id"]]) >= len(u) and not (strict and conflict(c, u))]
                if not opts:
                    ok = False
                    break
                if any(p["type"] == "volunteer" for p in u):
                    vc = lambda c: sum(p["type"] == "volunteer" for p in got[c["id"]])
                    low = min(vc(c) for c in opts)
                    opts = [c for c in opts if vc(c) == low]
                else:
                    most = max(cap[c["id"]] - len(got[c["id"]]) for c in opts)
                    opts = [c for c in opts if cap[c["id"]] - len(got[c["id"]]) == most]
                got[rng.choice(opts)["id"]].extend(u)
            if ok:
                best = got
                break
        if best:
            break
    if best is None:
        raise ValueError("Couldn't split the list fairly. Try again.")
    db.assignments.delete_many({"session_id": sid})
    for cid, members in best.items():
        for p in members:
            insert("assignments", {"session_id": sid, "caller_id": cid, "person_id": p["id"], "outcome": "", "note": ""})


# ---------- CSV exports ----------
def to_csv(header, data):
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(header)
    w.writerows(data)
    return ("﻿" + buf.getvalue()).encode("utf-8")


def tick(v):
    return {1: "Yes", 0: "No"}.get(v, "")


def export(kind, qs):
    people = {p["id"]: p for p in find("people")}
    if kind == "people":
        cols = ["id"] + PEOPLE_FIELDS
        data = []
        for p in sorted(people.values(), key=lambda p: (p["type"], nkey(p.get("sort_order")))):
            r = [p.get(c) for c in cols]
            r[cols.index("recruited_by")] = people.get(p.get("recruited_by"), {}).get("name", "")
            data.append(r)
        return "choir-people.csv", to_csv(cols, data)
    if kind == "session":
        sid = int(qs["id"][0])
        s = db.sessions.find_one({"_id": sid})
        rows_ = sorted(find("assignments", {"session_id": sid}), key=lambda a: (a["caller_id"], a["id"]))
        data = [[people[a["caller_id"]]["short_name"], people[a["person_id"]]["name"], people[a["person_id"]]["phone"],
                 people[a["person_id"]]["type"], a["outcome"], a["note"]] for a in rows_]
        return "care-%s.csv" % s["date"], to_csv(["Caller", "Name", "Phone", "Type", "Outcome", "Note"], data)
    if kind == "event":
        eid = int(qs["id"][0])
        e = db.events.find_one({"_id": eid})
        data = [[people[x["person_id"]]["name"], people[x["person_id"]]["type"], people[x["person_id"]]["phone"],
                 tick(x.get("d1")), tick(x.get("d2")), x.get("reason", "")]
                for x in db.entries.find({"event_id": eid, "included": 1})]
        data.sort(key=lambda r: r[1])
        return "event-%d.csv" % eid, to_csv(["Name", "Type", "Phone", e["day1"] or "Day 1", e["day2"] or "Day 2", "Reason"], data)
    if kind == "calllog":
        sessions = {s["id"]: s for s in find("sessions")}
        data = [[sessions[a["session_id"]]["date"], people[a["caller_id"]]["short_name"], people[a["person_id"]]["name"],
                 a["outcome"], a["note"]] for a in sorted(find("assignments"), key=lambda a: (a["session_id"], a["id"]))
                if a["session_id"] in sessions]
        return "call-log.csv", to_csv(["Date", "Caller", "Name", "Outcome", "Note"], data)
    raise KeyError(kind)


# ---------- writes ----------
def clean_person(body):
    data = {}
    for f in PEOPLE_FIELDS:
        if f not in body:
            continue
        v = body[f]
        if f in ("is_leader", "is_caller"):
            v = 1 if v else 0
        elif f in ("leader_rank", "caller_order", "recruited_by", "sort_order"):
            v = int(v) if str(v).strip() not in ("", "None", "null") else None
        else:
            v = (v or "").strip()
        data[f] = v
    if "name" in data and not data["name"]:
        raise ValueError("Name is required.")
    if data.get("type") not in (None, "chorister", "volunteer"):
        raise ValueError("Type must be chorister or volunteer.")
    return data


def handle_post(path, body):
    if path == "/api/people/save":
        data = clean_person(body)
        if not data.get("short_name") and data.get("name"):
            data["short_name"] = data["name"]
        if body.get("id"):
            db.people.update_one({"_id": int(body["id"])}, {"$set": data})
            return {"id": int(body["id"])}
        if data.get("sort_order") is None:
            same = [p.get("sort_order") or 0 for p in db.people.find({"type": data.get("type", "chorister")})]
            data["sort_order"] = max(same + [0]) + 1
        doc = dict(PEOPLE_DEFAULTS)
        doc.update(data)
        return {"id": insert("people", doc)}
    if path == "/api/people/delete":
        pid = int(body["id"])
        db.assignments.delete_many({"$or": [{"person_id": pid}, {"caller_id": pid}]})
        db.entries.delete_many({"person_id": pid})
        db.people.update_many({"recruited_by": pid}, {"$set": {"recruited_by": None}})
        db.people.delete_one({"_id": pid})
        return {}
    if path == "/api/sessions/create":
        date = (body.get("date") or "").strip()
        if not re.match(r"^\d{4}-\d{2}-\d{2}$", date):
            raise ValueError("Pick a date.")
        sid = insert("sessions", {"date": date, "label": (body.get("label") or "Care Tuesday").strip()})
        try:
            randomize(sid)
        except ValueError:
            db.sessions.delete_one({"_id": sid})
            raise
        return {"id": sid}
    if path == "/api/sessions/randomize":
        randomize(int(body["id"]))
        return {}
    if path == "/api/sessions/update":
        db.sessions.update_one({"_id": int(body["id"])}, {"$set": {"date": body["date"], "label": body.get("label", "")}})
        return {}
    if path == "/api/sessions/delete":
        db.assignments.delete_many({"session_id": int(body["id"])})
        db.sessions.delete_one({"_id": int(body["id"])})
        return {}
    if path == "/api/assignments/update":
        changes = {f: body[f] for f in ("caller_id", "outcome", "note") if f in body}
        db.assignments.update_one({"_id": int(body["id"])}, {"$set": changes})
        return {}
    if path == "/api/assignments/add":
        return {"id": insert("assignments", {"session_id": int(body["session_id"]), "caller_id": int(body["caller_id"]),
                                              "person_id": int(body["person_id"]), "outcome": "", "note": ""})}
    if path == "/api/assignments/delete":
        db.assignments.delete_one({"_id": int(body["id"])})
        return {}
    if path == "/api/events/create":
        name = (body.get("name") or "").strip()
        if not name:
            raise ValueError("Give the event a name.")
        eid = insert("events", {"name": name, "date": body.get("date", ""), "day1": body.get("day1", "").strip() or name,
                                "day2": body.get("day2", "").strip(), "title": body.get("title", "").strip()})
        for p in db.people.find({"status": {"$nin": list(EXCLUDED_STATUSES)}}):
            db.entries.insert_one({"event_id": eid, "person_id": p["_id"], "included": 1, "d1": None, "d2": None, "reason": ""})
        return {"id": eid}
    if path == "/api/events/update":
        db.events.update_one({"_id": int(body["id"])}, {"$set": {k: body.get(k, "") for k in ("name", "date", "day1", "day2", "title")}})
        return {}
    if path == "/api/events/delete":
        db.entries.delete_many({"event_id": int(body["id"])})
        db.events.delete_one({"_id": int(body["id"])})
        return {}
    if path == "/api/entries/update":
        key = {"event_id": int(body["event_id"]), "person_id": int(body["person_id"])}
        changes = {f: body[f] for f in ("included", "d1", "d2", "reason") if f in body}
        db.entries.update_one(key, {"$set": changes, "$setOnInsert": {k: v for k, v in
                              {"included": 1, "d1": None, "d2": None, "reason": ""}.items() if k not in changes}}, upsert=True)
        return {}
    if path == "/api/settings":
        db.settings.update_one({"_id": "settings"}, {"$set": {k: str(v) for k, v in body.items()}}, upsert=True)
        return {}
    raise KeyError(path)


# ---------- HTTP ----------
class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def send(self, code, body, ctype="application/json; charset=utf-8", extra=None):
        if isinstance(body, (dict, list)):
            body = json.dumps(body).encode("utf-8")
        elif isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        url = urlparse(self.path)
        try:
            if url.path in ("/", "/index.html"):
                with open(INDEX_PATH, "rb") as f:
                    return self.send(200, f.read(), "text/html; charset=utf-8")
            if url.path == "/api/state":
                with LOCK:
                    return self.send(200, state())
            if url.path.startswith("/api/export/"):
                with LOCK:
                    name, data = export(url.path.rsplit("/", 1)[1], parse_qs(url.query))
                return self.send(200, data, "text/csv; charset=utf-8", {"Content-Disposition": 'attachment; filename="%s"' % name})
            if url.path == "/api/backup":
                with LOCK:
                    data = backup_json()
                name = "choir-backup-%s.json" % datetime.now().strftime("%Y-%m-%d")
                return self.send(200, data, "application/json", {"Content-Disposition": 'attachment; filename="%s"' % name})
            self.send(404, {"error": "Not found"})
        except Exception as exc:  # noqa: BLE001
            self.send(500, {"error": str(exc)})

    def do_POST(self):
        url = urlparse(self.path)
        try:
            length = int(self.headers.get("Content-Length") or 0)
            body = json.loads(self.rfile.read(length) or b"{}")
            with LOCK:
                result = handle_post(url.path, body)
            self.send(200, result)
        except ValueError as exc:
            self.send(400, {"error": str(exc)})
        except KeyError:
            self.send(404, {"error": "Not found"})
        except Exception as exc:  # noqa: BLE001
            self.send(500, {"error": str(exc)})


def main():
    init_db()
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    url = "http://%s:%d" % (HOST, PORT)
    print("GPC Opic Choir is running at %s  (data: %s, database '%s')" % (url, MONGO_URI, DB_NAME))
    print("Press Ctrl+C or close this window to stop.")
    if "--no-browser" not in sys.argv:
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
