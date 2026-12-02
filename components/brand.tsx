import { useId } from "react";
import { cn } from "./ui";

/** Brand colours from the original logo. Fixed (not themed) so the mark looks the same everywhere. */
const INK = "#2A2A2C";
const TILE = "#FFFFFF";

/** viewBox for LogoArt (traced from the original artwork). */
export const LOGO_VIEWBOX = "90 90 490 490";

/**
 * The logo: a tilted column rising out of a mountain ridge, on a gold base. A flat trace of the
 * original 3D artwork with the shadows removed. app/icon.svg and brand/logo.svg are exports of it.
 */
export function LogoArt() {
  // Unique per instance (several marks can be on screen), with characters safe for url(#…).
  const id = `logo-gold-${useId().replace(/[^\w-]/g, "")}`;
  const gold = `url(#${id})`;
  return (
    <>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#9A6E36" />
          <stop offset=".45" stopColor="#F3CF78" />
          <stop offset="1" stopColor="#B5874A" />
        </linearGradient>
      </defs>
      <path
        fill={gold}
        fillRule="evenodd"
        d="M254 236 382 216 388 420 262 448ZM264 272a10 10 0 0 1 20-2l3 132a10 10 0 0 1-20 2ZM298 266a10 10 0 0 1 20-2l3 132a10 10 0 0 1-20 2ZM332 260a10 10 0 0 1 20-2l3 132a10 10 0 0 1-20 2Z"
      />
      <path fill={gold} d="M236 206C236 204 238 202 240 202L410 176 412 206 242 236C238 236 236 234 236 230Z" />
      <path fill={INK} d="M226 148 398 120 422 136 406 170 248 196 232 188Z" />
      {/* Mountain: dark ridge, then solid white faces in front of the pillar's base */}
      <path fill={INK} d="M150 505 228 388C234 378 244 378 250 388L286 442 376 312C384 300 394 300 402 312L508 500Z" />
      <path fill={TILE} d="M182 500 238 414 282 474 386 336 398 420 414 500Z" />
      <path
        fill={gold}
        d="M118 512 532 502C548 502 556 512 556 524 556 538 548 546 532 546L118 556C104 556 98 546 98 534 98 520 106 512 118 512Z"
      />
    </>
  );
}

/** GPC Opic Choir mark: the logo on its white tile (white in dark mode too, like an app icon). */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn("grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg ring-1 ring-border", className)}
      style={{ background: TILE }}
    >
      <svg viewBox={LOGO_VIEWBOX} className="size-full" aria-hidden>
        <LogoArt />
      </svg>
    </span>
  );
}
