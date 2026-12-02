"use client";

import { useState, type FormEvent } from "react";
import { KeyRound } from "lucide-react";
import { BrandMark } from "@/components/brand";
import { Button, Card, Field, Input } from "@/components/ui";

export default function LoginPage() {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode: code }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Couldn't sign in. Try again.");
      const next = new URLSearchParams(location.search).get("next") || "/";
      // Only follow same-site paths.
      location.replace(next.startsWith("/") && !next.startsWith("//") ? next : "/");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4">
      <Card className="w-full max-w-sm p-6">
        <form onSubmit={submit} className="space-y-5">
          <div className="flex items-center gap-3">
            <BrandMark className="size-12 rounded-xl" />
            <div className="leading-tight">
              <h1 className="font-display text-lg">GPC Opic Choir</h1>
              <p className="text-xs text-muted-foreground">Enter the choir admin passcode</p>
            </div>
          </div>
          <Field label="Passcode" error={error || undefined}>
            <Input
              icon={<KeyRound />}
              type="password"
              autoComplete="current-password"
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value)}
              aria-invalid={!!error}
            />
          </Field>
          <Button type="submit" className="w-full" disabled={busy || !code.trim()}>
            {busy ? "Signing in…" : "Sign in"}
          </Button>
        </form>
      </Card>
    </main>
  );
}
