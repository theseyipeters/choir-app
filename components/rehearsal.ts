"use client";

import { useRouter } from "next/navigation";
import { useData } from "./app-state";

/** Today's date as yyyy-mm-dd in the admin's own time zone (the server may be on UTC). */
export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** "Start rehearsal": creates today's rehearsal (or reopens it) and shows its check-in QR. */
export function useStartRehearsal() {
  const { S, act } = useData();
  const router = useRouter();
  const today = todayIso();
  const existing = S.events.find((e) => e.kind === "rehearsal" && e.date === today);
  const start = async () => {
    const r = await act<{ id: number }>("/api/events/rehearsal", { date: today }, existing ? undefined : "Rehearsal started");
    if (r) router.push(`/events/${r.id}?checkin=1`);
  };
  return { start, existing };
}
