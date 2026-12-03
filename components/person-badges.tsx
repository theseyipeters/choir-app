"use client";

import { useState } from "react";
import { Check, CircleHelp, PhoneForwarded, PhoneOff, PhoneMissed, Ban } from "lucide-react";
import { EXCLUDED_STATUSES, type Person } from "@/lib/types";
import { initials, NOT_REACHED, OUT_LABEL } from "@/lib/format";
import { PersonLabels } from "./labels";
import { Badge, cn, type BadgeVariant } from "./ui";

/** Labels (Chorister, AEJ Volunteers, custom…) plus role badges. Compact hides the default Chorister label. */
export function PersonBadges({ p, compact, noLabels }: { p: Person; compact?: boolean; noLabels?: boolean }) {
  return (
    <>
      {!noLabels && <PersonLabels p={p} hideChorister={compact} />}
      {!!p.is_leader && <Badge variant="maroon">Leader</Badge>}
      {!compact && !!p.is_caller && <Badge variant="gold">Caller</Badge>}
      {!compact && EXCLUDED_STATUSES.includes(p.status) && <Badge variant="warning">{p.status}</Badge>}
      {!!p.no_calls && !p.is_leader && !p.is_caller && (
        <Badge variant="outline" className="gap-1">
          <PhoneOff /> {compact ? "Off list" : "Not called"}
        </Badge>
      )}
    </>
  );
}

/** URL of someone's photo, or undefined when they don't have one. */
export const photoUrl = (p?: Pick<Person, "id" | "photo"> | null) => (p?.photo ? `/api/photo/${p.id}?v=${p.photo}` : undefined);

/** Round photo, or initials when there's no photo (or it fails to load). Pass `person` to pick up their photo. */
export function Avatar({
  name,
  person,
  className,
  ring,
}: {
  name: string;
  person?: Pick<Person, "id" | "photo"> | null;
  className?: string;
  ring?: boolean;
}) {
  const src = photoUrl(person);
  const [failed, setFailed] = useState<string>();
  return (
    <span
      className={cn(
        "relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-full border bg-muted text-[11px] font-semibold tracking-wide text-foreground/80 select-none",
        ring && "ring-2 ring-card",
        className,
      )}
    >
      {initials(name)}
      {src && failed !== src && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" onError={() => setFailed(src)} className="absolute inset-0 size-full object-cover" />
      )}
    </span>
  );
}

export function AvatarStack({ names, max = 4 }: { names: string[]; max?: number }) {
  return (
    <div className="flex -space-x-2">
      {names.slice(0, max).map((n) => (
        <Avatar key={n} name={n} ring className="size-7 text-[10px]" />
      ))}
      {names.length > max && (
        <span className="grid size-7 place-items-center rounded-full border bg-card text-[10px] font-semibold ring-2 ring-card">
          +{names.length - max}
        </span>
      )}
    </div>
  );
}

const VOICE_STYLE: Record<string, string> = {
  Soprano: "bg-maroon/10 text-maroon",
  Alto: "bg-amber/20 text-gold-foreground dark:text-amber",
  Tenor: "bg-info/10 text-info",
  Bass: "bg-foreground/8 text-foreground",
  Instrumentalist: "bg-success/12 text-success",
};
export const VOICE_BAR: Record<string, string> = {
  Soprano: "bg-maroon",
  Alto: "bg-amber",
  Tenor: "bg-info",
  Bass: "bg-foreground",
};
export function VoiceChip({ voice }: { voice: string }) {
  if (!voice) return <span className="text-xs text-muted-foreground/60">—</span>;
  return (
    <span className={cn("inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium", VOICE_STYLE[voice] || "bg-muted")}>
      {voice}
    </span>
  );
}

export const OUTCOME_META: Record<string, { variant: BadgeVariant; icon: typeof Check; short: string }> = {
  "": { variant: "default", icon: CircleHelp, short: "Not yet" },
  reached: { variant: "success", icon: Check, short: "Reached" },
  no_answer: { variant: "destructive", icon: PhoneMissed, short: "No answer" },
  switched_off: { variant: "destructive", icon: PhoneOff, short: "Off" },
  wrong_number: { variant: "destructive", icon: Ban, short: "Wrong no." },
  call_back: { variant: "warning", icon: PhoneForwarded, short: "Call back" },
};

export function OutcomeBadge({ outcome }: { outcome: string }) {
  const m = OUTCOME_META[outcome] ?? OUTCOME_META[""];
  const Icon = m.icon;
  const variant = NOT_REACHED.includes(outcome) ? "destructive" : m.variant;
  return (
    <Badge variant={variant}>
      <Icon /> {OUT_LABEL[outcome] ?? outcome}
    </Badge>
  );
}
