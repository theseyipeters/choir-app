"use client";

import { useMemo, useRef, useState } from "react";
import { ChevronDown, ClipboardPaste, Plus, Rows3, Trash2, TriangleAlert } from "lucide-react";
import { useApp } from "./app-state";
import { LabelBadge, LabelPicker } from "./labels";
import { Button, Dialog, Input, Menu, Segmented, Select, Textarea, cn } from "./ui";
import { digits, fmtDob, parseDob } from "@/lib/format";
import { PhotoPicker } from "./photo";

type Row = { key: number; name: string; phone: string; labels: number[]; voice_part: string; dob: string; photo: string | null };
let k = 0;
const blank = (labels: number[]): Row => ({ key: ++k, name: "", phone: "", labels, voice_part: "", dob: "", photo: null });

/** Parse "Name, phone" / "Name - phone" / "Name<TAB>phone" / "1. Name – phone" lines. */
function parseList(text: string, labels: number[]): Row[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*\d+[.)]\s*/, "").trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.match(/^(.*?)[\s,;\t–—-]*((?:\+?\d[\d\s-]{7,}\d))\s*$/);
      return { ...blank(labels), name: (m ? m[1] : l).replace(/[\s,;\t–—-]+$/, "").trim(), phone: m ? m[2].trim() : "" };
    })
    .filter((r) => r.name);
}

function RowLabels({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  const { S } = useApp();
  const chosen = (S?.labels ?? []).filter((l) => value.includes(l.id));
  return (
    <Menu
      align="end"
      className="w-72 p-3"
      trigger={({ toggle }) => (
        <button
          type="button"
          onClick={toggle}
          className="flex h-10 w-full items-center gap-1 overflow-hidden rounded-lg border border-input bg-card px-2 text-left hover:border-muted-foreground/40"
        >
          <span className="flex min-w-0 flex-1 gap-1 overflow-hidden">
            {chosen.length ? chosen.map((l) => <LabelBadge key={l.id} label={l} />) : <span className="text-sm text-muted-foreground/60">Labels…</span>}
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
        </button>
      )}
    >
      {() => <LabelPicker size="sm" value={value} onChange={onChange} />}
    </Menu>
  );
}

export function AddMembersDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { S, act } = useApp();
  const defaultLabels = useMemo(() => (S?.labels ?? []).filter((l) => l.system === "chorister").map((l) => l.id), [S?.labels]);
  const [mode, setMode] = useState<"rows" | "paste">("rows");
  const [rows, setRows] = useState<Row[]>(() => [blank([]), blank([]), blank([])]);
  const [touched, setTouched] = useState(false);
  const [paste, setPaste] = useState("");
  const [pasteLabels, setPasteLabels] = useState<number[] | null>(null);
  const [saving, setSaving] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  // Rows start with the default Chorister label once labels have loaded.
  const effRows = touched ? rows : rows.map((r) => ({ ...r, labels: r.labels.length ? r.labels : defaultLabels }));
  const pLabels = pasteLabels ?? defaultLabels;

  const byPhone = useMemo(() => {
    const m = new Map<string, string>();
    S?.people.forEach((p) => digits(p.phone).length >= 10 && m.set(digits(p.phone), p.name));
    return m;
  }, [S]);

  const ready = effRows.filter((r) => r.name.trim());
  const badDob = ready.filter((r) => parseDob(r.dob) === null).length;
  const pasted = parseList(paste, pLabels);

  const setAll = (fn: (rs: Row[]) => Row[]) => {
    setTouched(true);
    setRows(fn(effRows));
  };
  const update = (key: number, patch: Partial<Row>) => setAll((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const addRow = () => {
    setAll((rs) => [...rs, blank(rs.at(-1)?.labels ?? defaultLabels)]);
    setTimeout(() => listRef.current?.querySelector<HTMLInputElement>('[data-row]:last-child input[aria-label="Full name"]')?.focus(), 0);
  };

  const close = () => {
    setRows([blank([]), blank([]), blank([])]);
    setTouched(false);
    setPaste("");
    setPasteLabels(null);
    setMode("rows");
    onClose();
  };

  const save = async () => {
    setSaving(true);
    const r = await act<{ ids: number[] }>(
      "/api/people/bulk",
      { people: ready.map((x) => ({ name: x.name.trim(), short_name: x.name.trim(), phone: x.phone.trim(), labels: x.labels, voice_part: x.voice_part, dob: parseDob(x.dob) ?? "" })) },
      `${ready.length} ${ready.length === 1 ? "member" : "members"} added`,
    );
    if (r) {
      // The server returns ids in the same order as the rows it was sent.
      const photos = ready.map((x, i) => [r.ids[i], x.photo] as const).filter(([id, photo]) => id && photo);
      for (const [id, data] of photos) await act("/api/people/photo", { id, data });
    }
    setSaving(false);
    if (r) close();
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Add new members"
      description="Add several people at once. They're marked New. Give each one labels like Chorister or AEJ Volunteers."
      className="max-w-4xl"
      footer={
        <>
          <span className="mr-auto text-xs text-muted-foreground">
            {mode === "rows"
              ? badDob
                ? `Fix ${badDob} ${badDob === 1 ? "birthday" : "birthdays"} to continue`
                : `${ready.length} ready to add`
              : `${pasted.length} found in your list`}
          </span>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          {mode === "rows" ? (
            <Button onClick={save} disabled={saving || !ready.length || badDob > 0}>
              {saving ? "Adding…" : `Add ${ready.length || ""} ${ready.length === 1 ? "member" : "members"}`}
            </Button>
          ) : (
            <Button
              disabled={!pasted.length}
              onClick={() => {
                setAll((rs) => [...rs.filter((r) => r.name.trim()), ...pasted]);
                setPaste("");
                setMode("rows");
              }}
            >
              Review {pasted.length} {pasted.length === 1 ? "name" : "names"}
            </Button>
          )}
        </>
      }
    >
      <Segmented
        className="mb-4"
        value={mode}
        onChange={setMode}
        options={[
          { value: "rows", label: "Type them in", icon: <Rows3 /> },
          { value: "paste", label: "Paste a list", icon: <ClipboardPaste /> },
        ]}
      />

      {mode === "rows" ? (
        <>
          <div className="mb-2 hidden grid-cols-[1fr_150px_160px_110px_120px_32px] gap-2 px-1 text-xs font-medium text-muted-foreground sm:grid">
            <span>Photo &amp; name</span>
            <span>Phone</span>
            <span>Labels</span>
            <span>Voice</span>
            <span>Birthday</span>
          </div>
          <div ref={listRef} className="max-h-[48vh] space-y-2 overflow-y-auto p-1">
            {effRows.map((r, i) => {
              const dup = digits(r.phone).length >= 10 ? byPhone.get(digits(r.phone)) : undefined;
              const dob = parseDob(r.dob);
              return (
                <div key={r.key} data-row className="rounded-lg border p-2 sm:border-0 sm:p-0">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_150px_160px_110px_120px_32px] sm:items-center">
                    <div className="col-span-2 flex items-center gap-2 sm:col-span-1">
                      <PhotoPicker
                        compact
                        name={r.name.trim() || "this person"}
                        pending={r.photo}
                        onPick={(photo) => update(r.key, { photo })}
                        onRemove={() => update(r.key, { photo: null })}
                      />
                      <Input
                        value={r.name}
                        onChange={(e) => update(r.key, { name: e.target.value })}
                        placeholder={i === 0 ? "Full name" : ""}
                        aria-label="Full name"
                        data-autofocus={i === 0 ? true : undefined}
                      />
                    </div>
                    <Input
                      value={r.phone}
                      onChange={(e) => update(r.key, { phone: e.target.value })}
                      placeholder={i === 0 ? "0803 000 0000" : ""}
                      inputMode="tel"
                      aria-label="Phone"
                      className={cn("font-mono", dup && "border-maroon")}
                      onKeyDown={(e) => e.key === "Enter" && i === effRows.length - 1 && (e.preventDefault(), addRow())}
                    />
                    <RowLabels value={r.labels} onChange={(labels) => update(r.key, { labels })} />
                    <Select value={r.voice_part} onChange={(e) => update(r.key, { voice_part: e.target.value })} aria-label="Voice part">
                      <option value="">Voice…</option>
                      {["Soprano", "Alto", "Tenor", "Bass", "Instrumentalist"].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </Select>
                    <Input
                      value={r.dob}
                      onChange={(e) => update(r.key, { dob: e.target.value })}
                      placeholder={i === 0 ? "12/3 or 12/3/1995" : ""}
                      aria-label="Birthday (day/month, year optional)"
                      aria-invalid={dob === null}
                      title={dob ? fmtDob(dob) : "Day/month, year optional"}
                      className={cn("font-mono", dob === null && "border-maroon")}
                    />
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Remove row"
                      onClick={() => setAll((rs) => (rs.length > 1 ? rs.filter((x) => x.key !== r.key) : [blank(defaultLabels)]))}
                      className="justify-self-end text-muted-foreground"
                    >
                      <Trash2 />
                    </Button>
                  </div>
                  {dob === null && (
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-maroon">
                      <TriangleAlert className="size-3.5" /> Not a date we can read. Use day/month, like 12/3 or 12/3/1995
                    </p>
                  )}
                  {dup && (
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-maroon">
                      <TriangleAlert className="size-3.5" /> Same number as {dup}, already in the choir
                    </p>
                  )}
                </div>
              );
            })}
          </div>
          <Button variant="soft" size="sm" className="mt-3" onClick={addRow}>
            <Plus /> Add another row
          </Button>
          <p className="mt-2 text-xs text-muted-foreground">Tip: press Enter in the last phone box to add a new row.</p>
        </>
      ) : (
        <div className="space-y-4">
          <div>
            <p className="mb-2 text-sm text-muted-foreground">One person per line, e.g. a list copied from WhatsApp.</p>
            <Textarea
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              rows={8}
              autoFocus
              className="font-mono text-[13px]"
              placeholder={"1. Ada Okafor – 0803 123 4567\nTunde Bello, 0812 555 0101\nGrace Eze"}
            />
          </div>
          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">Labels for everyone in this list</p>
            <LabelPicker size="sm" value={pLabels} onChange={setPasteLabels} />
          </div>
          {pasted.length > 0 && (
            <div className="flex flex-wrap gap-1.5 border-t pt-3">
              {pasted.slice(0, 12).map((r) => (
                <span key={r.key} className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs">
                  {r.name}
                  {r.phone && <span className="font-mono text-muted-foreground">{r.phone}</span>}
                </span>
              ))}
              {pasted.length > 12 && <span className="text-xs text-muted-foreground">+{pasted.length - 12} more</span>}
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}
