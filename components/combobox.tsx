"use client";

import { forwardRef, useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, CornerDownLeft, History } from "lucide-react";
import { cn } from "./ui";

export type ComboOption = { value: string; hint?: string };

type Props = {
  value: string;
  onChange: (v: string) => void;
  /** Called when a suggestion is picked (not on free typing). */
  onPick?: (v: string) => void;
  options: ComboOption[];
  placeholder?: string;
  icon?: ReactNode;
  /** Heading above the suggestions, e.g. "Previous events". */
  label?: string;
  invalid?: boolean;
  className?: string;
  "data-autofocus"?: boolean;
};

const norm = (s: string) => s.trim().toLowerCase();

function Highlight({ text, q }: { text: string; q: string }) {
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded-sm bg-amber/30 text-inherit">{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}

/**
 * Text input with a suggestion list. Pick a previous value or just keep typing something new.
 * ↑/↓ move, Enter picks, Esc closes. The list renders in the page (or the enclosing dialog) so it's never clipped.
 */
export const Combobox = forwardRef<HTMLInputElement, Props>(function Combobox(
  { value, onChange, onPick, options, placeholder, icon, label = "Suggestions", invalid, className, ...rest },
  fwd,
) {
  const input = useRef<HTMLInputElement>(null);
  useImperativeHandle(fwd, () => input.current!);
  const listRef = useRef<HTMLDivElement>(null);
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [typed, setTyped] = useState(false); // filter only after the user types
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; width: number; maxH: number } | null>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);

  const q = typed ? value.trim() : "";
  const shown = useMemo(() => {
    const t = norm(q);
    const list = t ? options.filter((o) => norm(o.value).includes(t)) : options;
    // Prefix matches first, then the rest (keeps the "most recent first" order inside each group).
    return t ? [...list.filter((o) => norm(o.value).startsWith(t)), ...list.filter((o) => !norm(o.value).startsWith(t))] : list;
  }, [options, q]);
  const isNew = !!value.trim() && !options.some((o) => norm(o.value) === norm(value));

  const place = () => {
    const el = input.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 12;
    const above = r.top - 12;
    const up = below < 200 && above > below;
    setPos({
      left: r.left,
      width: r.width,
      maxH: Math.min(280, up ? above : below),
      ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }),
    });
    setHost(el.closest("dialog") ?? document.body);
  };
  const show = () => {
    place();
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    setActive(-1);
    setTyped(false);
  };
  const pick = (v: string) => {
    onChange(v);
    onPick?.(v);
    close();
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!input.current?.parentElement?.contains(t) && !listRef.current?.contains(t)) close();
    };
    const onMove = (e: Event) => {
      if (listRef.current?.contains(e.target as Node)) return;
      place();
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [open]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  return (
    <div className="relative">
      {icon && (
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground [&_svg]:size-4">{icon}</span>
      )}
      <input
        ref={input}
        {...rest}
        role="combobox"
        aria-expanded={open}
        aria-controls={id}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
        aria-invalid={invalid || undefined}
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        onClick={() => !open && show()}
        onChange={(e) => {
          onChange(e.target.value);
          setTyped(true);
          setActive(-1);
          if (!open) show();
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            if (!open) show();
            setActive((a) => Math.min(a + 1, shown.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, -1));
          } else if (e.key === "Enter" && open && active >= 0 && shown[active]) {
            e.preventDefault();
            pick(shown[active].value);
          } else if (e.key === "Escape" && open) {
            // Close the list, not a dialog around it.
            e.preventDefault();
            e.stopPropagation();
            close();
          } else if (e.key === "Tab") {
            close();
          }
        }}
        className={cn(
          "h-10 w-full rounded-lg border border-input bg-card pr-9 text-sm transition-[border,box-shadow] placeholder:text-muted-foreground/60 hover:border-muted-foreground/40 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/10 focus-visible:outline-none aria-invalid:border-destructive",
          icon ? "pl-9" : "pl-3",
          className,
        )}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label={open ? "Hide suggestions" : "Show suggestions"}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          if (open) close();
          else {
            setTyped(false);
            input.current?.focus();
            show();
          }
        }}
        className="absolute top-1/2 right-1.5 grid size-7 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
      </button>

      {open &&
        pos &&
        host &&
        (shown.length > 0 || isNew) &&
        createPortal(
          <div
            ref={listRef}
            id={id}
            role="listbox"
            style={{ position: "fixed", left: pos.left, top: pos.top, bottom: pos.bottom, width: Math.max(pos.width, 220), maxHeight: pos.maxH }}
            className="z-50 overflow-y-auto rounded-xl border bg-raised p-1 text-foreground shadow-lift"
            onMouseDown={(e) => e.preventDefault()} // keep focus in the input
          >
            {shown.length > 0 && (
              <div className="flex items-center gap-1.5 px-2.5 pt-1.5 pb-1 text-[11px] font-medium text-muted-foreground">
                <History className="size-3" /> {label}
              </div>
            )}
            {shown.map((o, i) => {
              const selected = norm(o.value) === norm(value);
              return (
                <div
                  key={o.value}
                  id={`${id}-${i}`}
                  data-idx={i}
                  role="option"
                  aria-selected={selected}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(o.value)}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm",
                    i === active && "bg-muted",
                  )}
                >
                  <span className="min-w-0 flex-1 truncate">
                    <Highlight text={o.value} q={q} />
                  </span>
                  {o.hint && <span className="shrink-0 text-xs text-muted-foreground">{o.hint}</span>}
                  {selected && <Check className="size-3.5 shrink-0" />}
                </div>
              );
            })}
            {isNew && (
              <div className={cn("flex items-center gap-2 px-2.5 py-2 text-xs text-muted-foreground", shown.length > 0 && "mt-1 border-t")}>
                <CornerDownLeft className="size-3.5" />
                New: <span className="truncate font-medium text-foreground">“{value.trim()}”</span>
              </div>
            )}
          </div>,
          host,
        )}
    </div>
  );
});
