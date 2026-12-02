"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { X } from "lucide-react";
import { useData } from "./app-state";
import { BrandMark } from "./brand";
import { Spinner } from "./ui";
import { eventWhenWhere } from "@/lib/format";
import type { ChoirEvent } from "@/lib/types";

/**
 * Full-screen check-in QR for an event. The code inside changes every 30 seconds (see
 * lib/server/checkin.ts), so it only works for people in the room. Keeps the screen awake and the
 * count live while it's open.
 */
export function CheckInQr({ e, onClose }: { e: ChoirEvent; onClose: () => void }) {
  const { S, reload } = useData();
  const [svg, setSvg] = useState("");
  const [error, setError] = useState("");
  const [window_, setWindow] = useState<{ start: number; end: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // Fetch the current code, draw it, and schedule the next one for when it changes.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let alive = true;
    const load = async () => {
      try {
        const r = await fetch(`/api/checkin-code?event=${e.id}`, { cache: "no-store" });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Couldn't load the check-in code.");
        const url = `${location.origin}/c/${e.id}?k=${encodeURIComponent(j.code)}`;
        const s = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#111111", light: "#ffffff" } });
        if (!alive) return;
        setSvg(s);
        setError("");
        const skew = Date.now() - j.now; // local clock minus server clock
        const end = j.changes_at + skew;
        setWindow({ start: end - 30_000, end });
        timer = setTimeout(load, Math.max(1000, end - Date.now() + 300));
      } catch (err) {
        if (!alive) return;
        setError((err as Error).message);
        timer = setTimeout(load, 5000);
      }
    };
    load();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [e.id]);

  // Countdown bar + live count.
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 250);
    const poll = setInterval(reload, 5000);
    return () => {
      clearInterval(tick);
      clearInterval(poll);
    };
  }, [reload]);

  // Keep the screen on while the code is showing; Esc closes.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      lock?.release().catch(() => {});
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const present = S.entries.filter((x) => x.event_id === e.id && x.included && x.d1 === 1).length;
  const visitors = S.visitors.filter((v) => v.event_id === e.id && !v.person_id).length;
  const left = window_ ? Math.max(0, Math.min(1, (window_.end - now) / (window_.end - window_.start))) : 0;
  const where = eventWhenWhere(e);

  return (
    <div className="fixed inset-0 z-[60] flex flex-col overflow-y-auto bg-white text-[#111]" role="dialog" aria-modal aria-label="Check-in QR code">
      <div className="flex items-center justify-between gap-3 px-5 pt-5">
        <div className="flex min-w-0 items-center gap-3">
          <BrandMark className="size-10" />
          <div className="min-w-0 leading-tight">
            <div className="truncate font-display text-lg">{S.settings.choir_name || "Choir Care"}</div>
            <div className="truncate text-xs text-black/55">{where}</div>
          </div>
        </div>
        <button onClick={onClose} className="grid size-10 shrink-0 place-items-center rounded-full bg-black/5 hover:bg-black/10" aria-label="Close">
          <X className="size-5" />
        </button>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center px-5 py-6 text-center">
        <h2 className="font-display text-3xl sm:text-4xl">{e.name}</h2>
        <p className="mt-2 text-base text-black/60">Scan with your phone camera to check in</p>

        <div className="mt-6 w-full max-w-[min(78vw,62vh)]">
          <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-black/10 bg-white p-3 shadow-sm">
            {svg ? (
              <div className="size-full [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: svg }} />
            ) : (
              <div className="flex size-full items-center justify-center gap-2 text-sm text-black/50">
                {error ? error : (
                  <>
                    <Spinner /> Loading code…
                  </>
                )}
              </div>
            )}
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-black/10" aria-hidden>
            <div className="h-full rounded-full bg-[#C9962E] transition-[width] duration-200 ease-linear" style={{ width: `${left * 100}%` }} />
          </div>
          <p className="mt-2 text-xs text-black/45">The code changes every 30 seconds, so screenshots won&apos;t work.</p>
        </div>

        <div className="mt-6 flex items-baseline gap-2">
          <span className="text-5xl font-semibold tabular-nums">{present}</span>
          <span className="text-lg text-black/60">checked in</span>
          {visitors > 0 && <span className="text-lg text-black/60">· {visitors} visitor{visitors === 1 ? "" : "s"}</span>}
        </div>
      </div>
    </div>
  );
}
