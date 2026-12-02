"use client";

import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { X } from "lucide-react";
import { createPortal } from "react-dom";
import {
  forwardRef,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

/* ============================== Button ============================== */
const buttonVariants = {
  default: "bg-primary text-primary-foreground hover:bg-primary/85",
  gold: "bg-amber text-gold-foreground hover:bg-amber/85",
  maroon: "bg-maroon text-white hover:bg-maroon/90 dark:text-black",
  outline: "border border-input bg-card hover:bg-muted",
  soft: "bg-muted text-foreground hover:bg-muted/70",
  ghost: "text-foreground hover:bg-muted",
  destructive: "bg-destructive text-white hover:brightness-110",
  "destructive-ghost": "text-destructive hover:bg-destructive/10",
};
const buttonSizes = {
  default: "h-10 px-4 text-sm",
  sm: "h-8 px-3 text-[13px]",
  lg: "h-11 px-5 text-[15px]",
  icon: "h-10 w-10",
  "icon-sm": "h-8 w-8",
};
export type ButtonVariant = keyof typeof buttonVariants;
export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: keyof typeof buttonSizes;
};
export function buttonClass(variant: ButtonVariant = "default", size: keyof typeof buttonSizes = "default") {
  return cn(
    "inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-colors",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    "disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
    buttonVariants[variant],
    buttonSizes[size],
  );
}
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, type = "button", ...props },
  ref,
) {
  return <button ref={ref} type={type} className={cn(buttonClass(variant, size), className)} {...props} />;
});

/* ============================== Card ============================== */
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-xl border bg-card", className)} {...props} />;
}
export function CardHeader({
  title,
  description,
  action,
  icon,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-4 px-5 pt-5 pb-3", className)}>
      <div className="flex min-w-0 items-start gap-3">
        {icon && (
          <span className="grid size-8 shrink-0 place-items-center rounded-lg border text-muted-foreground [&_svg]:size-4">
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <h3 className="text-[15px] leading-6 font-semibold">{title}</h3>
          {description && <p className="mt-0.5 text-[13px] text-muted-foreground">{description}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}
export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-5 pb-5", className)} {...props} />;
}

/* ============================== Form controls ============================== */
const field =
  "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm transition-[border,box-shadow] placeholder:text-muted-foreground/60 hover:border-muted-foreground/40 focus-visible:outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/10 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/15";

export const Input = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & { icon?: ReactNode; trailing?: ReactNode }
>(function Input({ className, icon, trailing, ...props }, ref) {
  if (!icon && !trailing) return <input ref={ref} className={cn(field, className)} {...props} />;
  return (
    <div className="relative">
      {icon && (
        <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground [&_svg]:size-4">
          {icon}
        </span>
      )}
      <input ref={ref} className={cn(field, icon && "pl-10", trailing && "pr-12", className)} {...props} />
      {trailing && <span className="absolute top-1/2 right-2.5 -translate-y-1/2">{trailing}</span>}
    </div>
  );
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, children, ...props },
  ref,
) {
  return (
    <select
      ref={ref}
      className={cn(
        field,
        "appearance-none bg-[length:15px] bg-[right_0.75rem_center] bg-no-repeat pr-9",
        "bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23897a8c' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m7 10 5 5 5-5'/%3E%3C/svg%3E\")]",
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
});

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(field, "h-auto py-2.5", className)} {...props} />;
}

export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("flex flex-col gap-1.5", className)}>
      <span className="text-[13px] font-medium text-foreground/85">{label}</span>
      {children}
      {error ? (
        <span className="text-xs font-medium text-destructive">{error}</span>
      ) : (
        hint && <span className="text-xs text-muted-foreground">{hint}</span>
      )}
    </label>
  );
}

export function Checkbox({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      type="checkbox"
      className={cn("size-4 rounded border-input accent-[var(--foreground)] disabled:opacity-40", className)}
      {...props}
    />
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        checked ? "bg-primary" : "bg-input",
      )}
    >
      <span
        className={cn(
          "inline-block size-5 rounded-full bg-white shadow-md transition-transform duration-200",
          checked ? "translate-x-[22px]" : "translate-x-0.5",
        )}
      />
    </button>
  );
}

export function SwitchRow({
  checked,
  onChange,
  label,
  description,
  icon,
  children,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className={cn("rounded-xl border p-4 transition-colors", checked && "border-foreground/25")}>
      <div className="flex items-center gap-3">
        {icon && (
          <span
            className={cn(
              "grid size-9 shrink-0 place-items-center rounded-lg [&_svg]:size-[18px]",
              checked ? "bg-foreground text-background" : "bg-muted text-muted-foreground",
            )}
          >
            {icon}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">{label}</div>
          {description && <div className="text-xs text-muted-foreground">{description}</div>}
        </div>
        <Toggle checked={checked} onChange={onChange} label={typeof label === "string" ? label : undefined} />
      </div>
      {checked && children && <div className="mt-3 border-t pt-3">{children}</div>}
    </div>
  );
}

/* ============================== Badge ============================== */
const badgeVariants = {
  default: "bg-muted text-muted-foreground",
  primary: "bg-foreground/8 text-foreground",
  maroon: "bg-maroon/10 text-maroon",
  gold: "bg-amber/20 text-gold-foreground dark:text-amber",
  success: "bg-success/14 text-success",
  warning: "bg-warning/16 text-warning",
  destructive: "bg-destructive/12 text-destructive",
  info: "bg-info/12 text-info",
  volunteer: "bg-volunteer/14 text-volunteer",
  outline: "border text-muted-foreground",
};
export type BadgeVariant = keyof typeof badgeVariants;
export function Badge({
  variant = "default",
  className,
  children,
  dot,
}: {
  variant?: BadgeVariant;
  className?: string;
  children: ReactNode;
  dot?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-medium leading-4 [&_svg]:size-3",
        badgeVariants[variant],
        className,
      )}
    >
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

/* ============================== Segmented ============================== */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
  size = "default",
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; count?: number; icon?: ReactNode }[];
  className?: string;
  size?: "default" | "sm";
}) {
  return (
    <div
      role="tablist"
      className={cn("inline-flex max-w-full gap-0.5 overflow-x-auto rounded-lg border bg-muted p-0.5 scrollbar-none", className)}
    >
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors [&_svg]:size-3.5",
              size === "sm" ? "h-7 px-3 text-xs" : "h-8 px-3.5 text-[13px]",
              on ? "bg-card text-foreground shadow-soft ring-1 ring-border dark:bg-background" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.icon}
            {o.label}
            {o.count !== undefined && (
              <span
                className={cn(
                  "min-w-5 rounded px-1 text-center text-[11px] tabular-nums",
                  on ? "bg-foreground text-background" : "text-muted-foreground",
                )}
              >
                {o.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ============================== Page header ============================== */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  back,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: ReactNode;
}) {
  return (
    <header className="relative mb-8">
      {back && <div className="mb-4">{back}</div>}
      <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          {eyebrow && (
            <div className="mb-1.5 text-xs font-medium tracking-wide text-maroon uppercase">{eyebrow}</div>
          )}
          <h1 className="font-display text-3xl leading-tight text-balance sm:text-[2.1rem]">{title}</h1>
          {description && <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

export function SectionTitle({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("mb-4 flex items-end justify-between gap-4", className)}>
      <h2 className="text-base font-semibold">{children}</h2>
      {action}
    </div>
  );
}

/* ============================== Stat ============================== */
const toneClass = {
  default: "bg-muted text-muted-foreground",
  primary: "bg-muted text-foreground",
  maroon: "bg-maroon/10 text-maroon",
  success: "bg-success/12 text-success",
  destructive: "bg-destructive/10 text-destructive",
  warning: "bg-warning/14 text-warning",
  gold: "bg-amber/20 text-gold-foreground dark:text-amber",
  volunteer: "bg-volunteer/12 text-volunteer",
};
export type Tone = keyof typeof toneClass;
export function Stat({
  label,
  value,
  icon,
  tone = "default",
  hint,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  icon?: ReactNode;
  tone?: Tone;
  hint?: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("p-5", className)}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-[13px] font-medium text-muted-foreground">{label}</span>
        {icon && (
          <span
            className={cn(
              "grid size-8 place-items-center rounded-lg [&_svg]:size-4",
              toneClass[tone],
            )}
          >
            {icon}
          </span>
        )}
      </div>
      <div className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">{value}</div>
      {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
    </Card>
  );
}

/* ============================== Progress ring ============================== */
export function ProgressRing({
  segments,
  total,
  size = 120,
  stroke = 12,
  children,
}: {
  segments: { value: number; className: string }[];
  total: number;
  size?: number;
  stroke?: number;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-muted" />
        {segments.map((s, i) => {
          const len = total ? (s.value / total) * c : 0;
          const el = (
            <circle
              key={i}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              strokeWidth={stroke}
              strokeDasharray={`${Math.max(0, len - (len > 4 ? 3 : 0))} ${c}`}
              strokeDashoffset={-offset}
              strokeLinecap={len > 4 ? "round" : "butt"}
              className={cn("transition-all duration-700", s.className)}
            />
          );
          offset += len;
          return el;
        })}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

export function Bar({ value, total, className }: { value: number; total: number; className?: string }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-muted">
      <div
        className={cn("h-full rounded-full bg-primary transition-all duration-700", className)}
        style={{ width: `${total ? (value / total) * 100 : 0}%` }}
      />
    </div>
  );
}

/* ============================== Empty state ============================== */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-14 text-center",
        className,
      )}
    >
      {icon && (
        <div className="mb-4 grid size-11 place-items-center rounded-xl border text-muted-foreground [&_svg]:size-5">
          {icon}
        </div>
      )}
      <p className="font-semibold">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/* ============================== Table ============================== */
export function Table({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("overflow-x-auto rounded-xl border bg-card", className)}>
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  );
}
export function Th({ className, children, ...props }: HTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      className={cn(
        "h-10 border-b px-4 text-left text-xs font-medium whitespace-nowrap text-muted-foreground",
        className,
      )}
      {...props}
    >
      {children}
    </th>
  );
}
export function Td({ className, children, ...props }: HTMLAttributes<HTMLTableCellElement> & { colSpan?: number }) {
  return (
    <td className={cn("border-b border-border/70 px-4 py-3 align-middle", className)} {...props}>
      {children}
    </td>
  );
}

/* ============================== Dialog / Sheet ============================== */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  side,
  header,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  /** "right" renders a full-height side sheet (bottom sheet on phones) */
  side?: "right";
  /** Replace the default header entirely */
  header?: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // showModal focuses the first focusable element; prefer an explicitly marked field.
      d.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className={cn(
        "overflow-hidden bg-card text-foreground shadow-lift",
        side === "right"
          ? "sheet m-0 mt-auto h-[92dvh] max-h-[92dvh] w-full max-w-none rounded-t-2xl border-t sm:mt-0 sm:ml-auto sm:h-dvh sm:max-h-dvh sm:max-w-xl sm:rounded-none sm:border-t-0 sm:border-l"
          : "m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border",
        className,
      )}
    >
      {open && (
        <div className={cn("flex flex-col", side === "right" && "h-full")}>
          {header ?? (
            <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-2">
              <div>
                <h2 className="text-lg leading-tight font-semibold">{title}</h2>
                {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
              </div>
              <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close" className="-mt-1 -mr-2">
                <X />
              </Button>
            </div>
          )}
          {children && <div className={cn("px-6 py-4", side === "right" && "flex-1 overflow-y-auto")}>{children}</div>}
          {footer && <div className="flex items-center justify-end gap-2 border-t px-6 py-4">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

/* ============================== Menu (popover) ============================== */
export function Menu({
  trigger,
  children,
  align = "end",
  className,
  size = { w: 220, h: 340 },
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode;
  children: (close: () => void) => ReactNode;
  align?: "start" | "end";
  className?: string;
  /** Approximate popover size, used to flip it upward / keep it on screen. */
  size?: { w: number; h: number };
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<React.CSSProperties>({});
  const [host, setHost] = useState<HTMLElement | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) =>
      !ref.current?.contains(e.target as Node) && !pop.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Close just this popover (not a dialog around it) and hand focus back to the trigger.
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      ref.current?.querySelector<HTMLElement>("button")?.focus();
    };
    const onScroll = () => setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);
  const toggle = () => {
    // Fixed positioning so the menu escapes cards with overflow / stacking contexts.
    const r = ref.current!.getBoundingClientRect();
    // Inside a modal <dialog>, render in the dialog (the top layer); elsewhere on <body>.
    setHost(ref.current!.closest("dialog") ?? document.body);
    const up = r.bottom + size.h > window.innerHeight && r.top > size.h;
    setPos({
      position: "fixed",
      ...(up ? { bottom: window.innerHeight - r.top + 8 } : { top: r.bottom + 8 }),
      ...(align === "end"
        ? { right: Math.max(8, Math.min(window.innerWidth - r.right, window.innerWidth - size.w - 8)) }
        : { left: Math.max(8, Math.min(r.left, window.innerWidth - size.w - 8)) }),
    });
    setOpen((o) => !o);
  };
  return (
    <div ref={ref} className="relative">
      {trigger({ open, toggle })}
      {open &&
        host &&
        createPortal(
          <div
            ref={pop}
            style={pos}
            className={cn(
              "z-50 max-h-80 min-w-52 overflow-y-auto rounded-xl border bg-raised p-1 text-foreground shadow-lift",
              className,
            )}
          >
            {children(() => setOpen(false))}
          </div>,
          host,
        )}
    </div>
  );
}
export function MenuItem({
  children,
  onClick,
  active,
  className,
}: {
  children: ReactNode;
  onClick: () => void;
  active?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-muted [&_svg]:size-4 [&_svg]:text-muted-foreground",
        active && "bg-muted font-medium",
        className,
      )}
    >
      {children}
    </button>
  );
}
export function MenuLabel({ children }: { children: ReactNode }) {
  return <div className="px-3 pt-1.5 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{children}</div>;
}

/* ============================== Misc ============================== */
export function Spinner({ className }: { className?: string }) {
  return (
    <span className={cn("inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent", className)} />
  );
}

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-b-2 bg-raised px-1 font-sans text-[11px] font-medium text-muted-foreground",
        className,
      )}
    >
      {children}
    </kbd>
  );
}

export function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("font-mono text-[0.9em] tracking-tight tabular-nums", className)}>{children}</span>;
}
