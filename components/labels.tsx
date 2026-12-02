"use client";

import { Check, Plus, Tag, Trash2 } from "lucide-react";
import { useState } from "react";
import { useApp } from "./app-state";
import { Button, Input, cn } from "./ui";
import type { Label, LabelColor, Person } from "@/lib/types";

/** Flat, muted label colours that sit well on a black & white UI. */
export const LABEL_COLORS: Record<LabelColor, { name: string; badge: string; swatch: string }> = {
  gray: { name: "Gray", badge: "bg-foreground/8 text-foreground/80", swatch: "bg-[oklch(0.6_0_0)]" },
  black: { name: "Black", badge: "bg-foreground text-background", swatch: "bg-foreground" },
  maroon: { name: "Maroon", badge: "bg-maroon/12 text-maroon", swatch: "bg-maroon" },
  red: { name: "Red", badge: "bg-[oklch(0.58_0.2_27/0.12)] text-[oklch(0.52_0.2_27)] dark:text-[oklch(0.74_0.15_27)]", swatch: "bg-[oklch(0.58_0.2_27)]" },
  orange: { name: "Orange", badge: "bg-volunteer/14 text-volunteer", swatch: "bg-volunteer" },
  amber: { name: "Amber", badge: "bg-amber/22 text-gold-foreground dark:text-amber", swatch: "bg-amber" },
  green: { name: "Green", badge: "bg-success/12 text-success", swatch: "bg-success" },
  teal: { name: "Teal", badge: "bg-[oklch(0.55_0.09_195/0.13)] text-[oklch(0.48_0.09_195)] dark:text-[oklch(0.78_0.09_195)]", swatch: "bg-[oklch(0.55_0.09_195)]" },
  blue: { name: "Blue", badge: "bg-info/12 text-info", swatch: "bg-info" },
  violet: { name: "Violet", badge: "bg-[oklch(0.5_0.15_295/0.12)] text-[oklch(0.46_0.15_295)] dark:text-[oklch(0.76_0.12_295)]", swatch: "bg-[oklch(0.5_0.15_295)]" },
  pink: { name: "Pink", badge: "bg-[oklch(0.6_0.16_350/0.12)] text-[oklch(0.52_0.16_350)] dark:text-[oklch(0.78_0.12_350)]", swatch: "bg-[oklch(0.6_0.16_350)]" },
};
const colorOf = (c: string) => LABEL_COLORS[c as LabelColor] ?? LABEL_COLORS.gray;

export function LabelBadge({ label, className }: { label: Label; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] leading-4 font-medium whitespace-nowrap",
        colorOf(label.color).badge,
        className,
      )}
    >
      {label.name}
    </span>
  );
}

/** Labels for a person, in the label order. `hideChorister` drops the default Chorister label where space is tight. */
export function PersonLabels({ p, hideChorister }: { p: Pick<Person, "labels">; hideChorister?: boolean }) {
  const { S } = useApp();
  if (!S) return null;
  return (
    <>
      {S.labels
        .filter((l) => p.labels?.includes(l.id) && !(hideChorister && l.system === "chorister"))
        .map((l) => (
          <LabelBadge key={l.id} label={l} />
        ))}
    </>
  );
}

/** Toggleable label chips. */
export function LabelPicker({ value, onChange, size = "default" }: { value: number[]; onChange: (v: number[]) => void; size?: "default" | "sm" }) {
  const { S } = useApp();
  if (!S) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {S.labels.map((l) => {
        const on = value.includes(l.id);
        return (
          <button
            key={l.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== l.id) : [...value, l.id])}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md border font-medium transition-colors",
              size === "sm" ? "h-7 px-2 text-xs" : "h-8 px-2.5 text-[13px]",
              on ? cn("border-transparent", colorOf(l.color).badge) : "text-muted-foreground hover:border-foreground/30 hover:text-foreground",
            )}
          >
            {on ? <Check className="size-3.5" /> : <span className={cn("size-2 rounded-full", colorOf(l.color).swatch)} />}
            {l.name}
          </button>
        );
      })}
    </div>
  );
}

function ColorPicker({ value, onChange }: { value: string; onChange: (c: LabelColor) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {(Object.keys(LABEL_COLORS) as LabelColor[]).map((c) => (
        <button
          key={c}
          type="button"
          title={LABEL_COLORS[c].name}
          aria-label={LABEL_COLORS[c].name}
          aria-pressed={value === c}
          onClick={() => onChange(c)}
          className={cn(
            "grid size-6 place-items-center rounded-full ring-offset-2 ring-offset-card transition-shadow",
            LABEL_COLORS[c].swatch,
            value === c && "ring-2 ring-foreground",
          )}
        >
          {value === c && <Check className="size-3 text-white mix-blend-difference" />}
        </button>
      ))}
    </div>
  );
}

/** Settings card body: rename, recolour, add and delete labels. */
export function LabelManager() {
  const { S, act, confirm } = useApp();
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState<LabelColor>("gray");
  if (!S) return null;

  const start = (l?: Label) => {
    setEditing(l ? l.id : "new");
    setName(l?.name ?? "");
    setColor((l?.color as LabelColor) ?? "blue");
  };
  const save = async () => {
    const r = await act("/api/labels/save", { id: editing === "new" ? undefined : editing, name, color }, editing === "new" ? "Label created" : "Label saved");
    if (r) setEditing(null);
  };
  const del = async (l: Label) => {
    const n = S.people.filter((p) => p.labels?.includes(l.id)).length;
    if (
      await confirm({
        title: `Delete “${l.name}”?`,
        description: n ? `It will be removed from ${n} ${n === 1 ? "person" : "people"}. Their other details stay.` : "No one has this label yet.",
        confirmLabel: "Delete label",
        destructive: true,
      })
    )
      act("/api/labels/delete", { id: l.id }, "Label deleted");
  };

  const editor = (
    <div className="space-y-3 rounded-lg border p-3">
      <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Label name, e.g. Ushering team" data-autofocus autoFocus />
      <ColorPicker value={color} onChange={setColor} />
      <div className="flex items-center justify-between gap-2">
        <LabelBadge label={{ id: 0, name: name || "Preview", color }} />
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => setEditing(null)}>
            Cancel
          </Button>
          <Button size="sm" onClick={save} disabled={!name.trim()}>
            Save
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-2">
      {S.labels.map((l) =>
        editing === l.id ? (
          <div key={l.id}>{editor}</div>
        ) : (
          <div key={l.id} className="flex items-center gap-3 rounded-lg border px-3 py-2">
            <LabelBadge label={l} />
            <span className="flex-1 text-xs text-muted-foreground">
              {S.people.filter((p) => p.labels?.includes(l.id)).length} people{l.system ? " · built in" : ""}
            </span>
            <Button variant="ghost" size="sm" onClick={() => start(l)}>
              Edit
            </Button>
            {!l.system && (
              <Button variant="destructive-ghost" size="icon-sm" onClick={() => del(l)} aria-label={`Delete ${l.name}`}>
                <Trash2 />
              </Button>
            )}
          </div>
        ),
      )}
      {editing === "new" ? (
        editor
      ) : (
        <Button variant="outline" size="sm" onClick={() => start()}>
          <Plus /> New label
        </Button>
      )}
    </div>
  );
}

export { Tag as LabelIcon };
