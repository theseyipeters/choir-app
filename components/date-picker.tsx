"use client";

import { forwardRef, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { Menu, cn } from "./ui";

/* ---------- date helpers (all local time, values are "yyyy-mm-dd") ---------- */
const pad = (n: number) => String(n).padStart(2, "0");
export const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromIso = (s: string) => {
  const [y, m, d] = (s || "").split("-").map(Number);
  return y && m && d ? new Date(y, m - 1, d) : null;
};
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const addMonths = (d: Date, n: number) => {
  const t = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  return new Date(t.getFullYear(), t.getMonth(), Math.min(d.getDate(), last));
};
const sameDay = (a: Date | null, b: Date | null) => !!a && !!b && toIso(a) === toIso(b);
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DOW = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export function nextWeekday(weekday: number, from = new Date()) {
  const diff = (weekday - from.getDay() + 7) % 7 || 7;
  return addDays(new Date(from.getFullYear(), from.getMonth(), from.getDate()), diff);
}

export type Preset = { label: string; date: Date };

/** Quick picks for services: today and the coming weekend. */
export const eventPresets = (): Preset[] => {
  const t = new Date();
  return [
    { label: "Today", date: new Date(t.getFullYear(), t.getMonth(), t.getDate()) },
    { label: "Saturday", date: nextWeekday(6) },
    { label: "Sunday", date: nextWeekday(0) },
  ];
};

type CalendarProps = {
  value: string;
  onSelect: (iso: string) => void;
  /** 0 = Sunday … 6 = Saturday. That weekday's column is emphasised (e.g. Tuesdays for Care Tuesday). */
  highlightWeekday?: number;
  /** Dates that already have something on them, shown with a dot (with an optional tooltip). */
  marked?: Record<string, string>;
  presets?: Preset[];
  onClear?: () => void;
};

/** Month calendar with keyboard support: arrows move a day/week, PageUp/PageDown a month, Home/End the week, Enter picks. */
export function Calendar({ value, onSelect, highlightWeekday, marked = {}, presets, onClear }: CalendarProps) {
  const selected = fromIso(value);
  const today = useMemo(() => {
    const t = new Date();
    return new Date(t.getFullYear(), t.getMonth(), t.getDate());
  }, []);
  const [focus, setFocus] = useState<Date>(selected ?? today);
  const [view, setView] = useState<"days" | "months">("days");
  const grid = useRef<HTMLDivElement>(null);

  // Keep keyboard focus on the focused day.
  useEffect(() => {
    if (view === "days") grid.current?.querySelector<HTMLButtonElement>(`[data-iso="${toIso(focus)}"]`)?.focus();
  }, [focus, view]);

  const first = new Date(focus.getFullYear(), focus.getMonth(), 1);
  const start = addDays(first, -first.getDay());
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const weeks = days[35].getMonth() !== focus.getMonth() ? 5 : 6;

  const onKey = (e: KeyboardEvent) => {
    const move: Record<string, () => Date> = {
      ArrowLeft: () => addDays(focus, -1),
      ArrowRight: () => addDays(focus, 1),
      ArrowUp: () => addDays(focus, -7),
      ArrowDown: () => addDays(focus, 7),
      PageUp: () => addMonths(focus, e.shiftKey ? -12 : -1),
      PageDown: () => addMonths(focus, e.shiftKey ? 12 : 1),
      Home: () => addDays(focus, -focus.getDay()),
      End: () => addDays(focus, 6 - focus.getDay()),
    };
    if (move[e.key]) {
      e.preventDefault();
      setFocus(move[e.key]());
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect(toIso(focus));
    }
  };

  return (
    <div className="w-[284px] select-none">
      {/* header */}
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setView(view === "days" ? "months" : "days")}
          className="rounded-md px-2 py-1 text-sm font-semibold hover:bg-muted"
          aria-label={view === "days" ? "Choose month and year" : "Back to days"}
        >
          {view === "days" ? `${MONTHS[focus.getMonth()]} ${focus.getFullYear()}` : focus.getFullYear()}
        </button>
        <div className="flex gap-0.5">
          <NavButton label={view === "days" ? "Previous month" : "Previous year"} onClick={() => setFocus(addMonths(focus, view === "days" ? -1 : -12))}>
            <ChevronLeft />
          </NavButton>
          <NavButton label={view === "days" ? "Next month" : "Next year"} onClick={() => setFocus(addMonths(focus, view === "days" ? 1 : 12))}>
            <ChevronRight />
          </NavButton>
        </div>
      </div>

      {view === "months" ? (
        <div className="grid grid-cols-3 gap-1 py-1">
          {MONTHS.map((m, i) => {
            const on = i === focus.getMonth();
            const isNow = i === today.getMonth() && focus.getFullYear() === today.getFullYear();
            return (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setFocus(new Date(focus.getFullYear(), i, Math.min(focus.getDate(), new Date(focus.getFullYear(), i + 1, 0).getDate())));
                  setView("days");
                }}
                className={cn(
                  "h-10 rounded-md text-sm transition-colors",
                  on ? "bg-foreground font-medium text-background" : "hover:bg-muted",
                  !on && isNow && "font-semibold text-maroon",
                )}
              >
                {m.slice(0, 3)}
              </button>
            );
          })}
        </div>
      ) : (
        <div role="grid" aria-label={`${MONTHS[focus.getMonth()]} ${focus.getFullYear()}`} onKeyDown={onKey} ref={grid}>
          <div role="row" className="grid grid-cols-7">
            {DOW.map((d, i) => (
              <div
                key={d}
                role="columnheader"
                className={cn("pb-1 text-center text-[11px] font-medium text-muted-foreground", i === highlightWeekday && "text-maroon")}
              >
                {d}
              </div>
            ))}
          </div>
          {Array.from({ length: weeks }, (_, w) => (
            <div key={w} role="row" className="grid grid-cols-7">
              {days.slice(w * 7, w * 7 + 7).map((d) => {
                const iso = toIso(d);
                const out = d.getMonth() !== focus.getMonth();
                const isSel = sameDay(d, selected);
                const isToday = sameDay(d, today);
                const isFocus = sameDay(d, focus);
                const hl = d.getDay() === highlightWeekday;
                const mark = marked[iso];
                return (
                  <div key={iso} role="gridcell" aria-selected={isSel} className="p-px">
                    <button
                      type="button"
                      data-iso={iso}
                      tabIndex={isFocus ? 0 : -1}
                      title={mark}
                      onClick={() => onSelect(iso)}
                      aria-label={`${d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}${mark ? `, ${mark}` : ""}`}
                      className={cn(
                        "relative grid h-9 w-full place-items-center rounded-md text-[13px] tabular-nums transition-colors outline-none",
                        "focus-visible:ring-2 focus-visible:ring-ring/40",
                        isSel
                          ? "bg-foreground font-semibold text-background"
                          : cn("hover:bg-muted", out && "text-muted-foreground/50", hl && !out && "bg-maroon/8 font-medium", isToday && "font-semibold text-maroon"),
                      )}
                    >
                      {d.getDate()}
                      {isToday && !isSel && <span className="absolute inset-x-3 bottom-1 h-px bg-maroon" />}
                      {mark && <span className={cn("absolute top-1 right-1.5 size-1 rounded-full", isSel ? "bg-background" : "bg-amber")} />}
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}

      {/* footer */}
      <div className="mt-2 flex flex-wrap items-center gap-1 border-t pt-2">
        {(presets ?? [{ label: "Today", date: today }]).map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => onSelect(toIso(p.date))}
            className="h-7 rounded-md border px-2 text-xs font-medium hover:bg-muted"
          >
            {p.label}
          </button>
        ))}
        {onClear && value && (
          <button type="button" onClick={onClear} className="ml-auto h-7 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
            Clear
          </button>
        )}
      </div>
    </div>
  );
}

function NavButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground [&_svg]:size-4"
    >
      {children}
    </button>
  );
}

type DatePickerProps = Omit<CalendarProps, "onSelect" | "onClear"> & {
  onChange: (iso: string) => void;
  placeholder?: string;
  /** Show a × to empty the field (for optional dates). */
  clearable?: boolean;
  className?: string;
  id?: string;
};

/** Button that shows the chosen date and opens a calendar popover. Works inside dialogs too. */
export const DatePicker = forwardRef<HTMLButtonElement, DatePickerProps>(function DatePicker(
  { value, onChange, placeholder = "Pick a date", clearable, className, id, ...cal },
  ref,
) {
  const d = fromIso(value);
  return (
    <Menu
      align="start"
      size={{ w: 312, h: 400 }}
      className="max-h-none overflow-y-visible p-3"
      trigger={({ toggle, open }) => (
        <div className="relative">
          <button
            ref={ref}
            id={id}
            type="button"
            onClick={toggle}
            aria-haspopup="dialog"
            aria-expanded={open}
            onKeyDown={(e) => e.key === "ArrowDown" && !open && (e.preventDefault(), toggle())}
            className={cn(
              "flex h-10 w-full items-center gap-2.5 rounded-lg border border-input bg-card px-3 text-left text-sm transition-[border,box-shadow]",
              "hover:border-muted-foreground/40 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/10 focus-visible:outline-none",
              open && "border-ring ring-2 ring-ring/10",
              className,
            )}
          >
            <CalendarDays className="size-4 shrink-0 text-muted-foreground" />
            <span className={cn("min-w-0 flex-1 truncate", !d && "text-muted-foreground/60")}>
              {d ? d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : placeholder}
            </span>
          </button>
          {clearable && d && (
            <button
              type="button"
              aria-label="Clear date"
              onClick={() => onChange("")}
              className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      )}
    >
      {(close) => (
        <Calendar
          {...cal}
          value={value}
          onSelect={(iso) => {
            onChange(iso);
            close();
          }}
          onClear={
            clearable
              ? () => {
                  onChange("");
                  close();
                }
              : undefined
          }
        />
      )}
    </Menu>
  );
});
