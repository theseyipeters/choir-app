"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import type { AppState, Person } from "@/lib/types";
import { Button, Dialog } from "./ui";

export async function api<T = Record<string, unknown>>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(path, body === undefined ? { cache: "no-store" } : {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (r.status === 401) {
    // Signed out (cookie expired or the passcode changed): back to the sign-in page.
    location.href = `/login?next=${encodeURIComponent(location.pathname + location.search)}`;
    throw new Error("Please sign in again.");
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Something went wrong");
  return j as T;
}

type Ctx = {
  S: AppState | null;
  P: Record<number, Person>;
  error: string | null;
  reload: () => Promise<void>;
  /** Run a POST action, refresh state, show a toast. Returns the result, or undefined on error. */
  act: <T = Record<string, unknown>>(path: string, body: unknown, msg?: string) => Promise<T | undefined>;
  confirm: (opts: ConfirmOpts) => Promise<boolean>;
};
type ConfirmOpts = { title: string; description?: ReactNode; confirmLabel?: string; destructive?: boolean };

const AppCtx = createContext<Ctx | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [S, setS] = useState<AppState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dlg, setDlg] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);

  const reload = useCallback(async () => {
    try {
      setS(await api<AppState>("/api/state"));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const act = useCallback(
    async <T,>(path: string, body: unknown, msg?: string) => {
      try {
        const r = await api<T>(path, body);
        await reload();
        if (msg) toast.success(msg);
        return r;
      } catch (e) {
        toast.error((e as Error).message);
        return undefined;
      }
    },
    [reload],
  );

  const confirm = useCallback(
    (opts: ConfirmOpts) => new Promise<boolean>((resolve) => setDlg({ ...opts, resolve })),
    [],
  );
  const close = (v: boolean) => {
    dlg?.resolve(v);
    setDlg(null);
  };

  const P = useMemo(() => Object.fromEntries((S?.people || []).map((p) => [p.id, p])), [S]);

  return (
    <AppCtx.Provider value={{ S, P, error, reload, act: act as Ctx["act"], confirm }}>
      {children}
      <Dialog
        open={!!dlg}
        onClose={() => close(false)}
        title={dlg?.title}
        description={dlg?.description}
        footer={
          <>
            <Button variant="outline" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button variant={dlg?.destructive ? "destructive" : "default"} onClick={() => close(true)} autoFocus>
              {dlg?.confirmLabel || "Continue"}
            </Button>
          </>
        }
      />
    </AppCtx.Provider>
  );
}

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp must be used inside AppStateProvider");
  return c;
}

/** Like useApp, but only for pages rendered once data has loaded (the shell guarantees that). */
export function useData() {
  const c = useApp();
  return { ...c, S: c.S as AppState };
}
