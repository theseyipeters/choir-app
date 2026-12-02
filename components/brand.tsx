import { cn } from "./ui";

/** Choir Care mark: a pair of beamed notes on a solid tile. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn("grid size-9 place-items-center rounded-lg bg-foreground text-background", className)}>
      <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden>
        <path d="M9 17.5V6.2c0-.5.4-1 .9-1.1l8.6-1.8c.6-.1 1.2.3 1.2 1V15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <path d="M9 9.2 19.7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
        <ellipse cx="6.4" cy="17.6" rx="2.9" ry="2.3" transform="rotate(-18 6.4 17.6)" />
        <ellipse cx="17.1" cy="15.2" rx="2.9" ry="2.3" transform="rotate(-18 17.1 15.2)" />
      </svg>
    </span>
  );
}
