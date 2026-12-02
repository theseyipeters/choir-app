"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { Button, cn } from "./ui";

export type ThemePref = "light" | "dark" | "system";
const KEY = "choir-theme";

/** Runs before paint (inlined in <head>) so the page never flashes the wrong theme. */
export const themeScript = `(function(){try{var p=localStorage.getItem("${KEY}")||"system";var d=p==="dark"||(p==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light";}catch(e){}})();`;

function apply(pref: ThemePref) {
  const dark = pref === "dark" || (pref === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

export function useTheme() {
  const [pref, setPref] = useState<ThemePref>("system");
  useEffect(() => {
    setPref((localStorage.getItem(KEY) as ThemePref) || "system");
  }, []);
  useEffect(() => {
    if (pref !== "system") return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const on = () => apply("system");
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [pref]);
  const set = (p: ThemePref) => {
    localStorage.setItem(KEY, p);
    setPref(p);
    apply(p);
    window.dispatchEvent(new CustomEvent("choir-theme", { detail: p }));
  };
  // keep multiple switchers in sync
  useEffect(() => {
    const on = (e: Event) => setPref((e as CustomEvent<ThemePref>).detail);
    window.addEventListener("choir-theme", on);
    return () => window.removeEventListener("choir-theme", on);
  }, []);
  return { pref, set };
}

const OPTIONS: { value: ThemePref; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

/** Three-way switch: light / dark / system. */
export function ThemeSwitch({ className, withLabels }: { className?: string; withLabels?: boolean }) {
  const { pref, set } = useTheme();
  return (
    <div role="radiogroup" aria-label="Theme" className={cn("inline-flex gap-0.5 rounded-lg border bg-muted p-0.5", className)}>
      {OPTIONS.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={pref === value}
          title={label}
          onClick={() => set(value)}
          className={cn(
            "inline-flex h-7 flex-1 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors",
            pref === value ? "bg-card text-foreground shadow-soft ring-1 ring-border dark:bg-background" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icon className="size-3.5" />
          {withLabels ? label : <span className="sr-only">{label}</span>}
        </button>
      ))}
    </div>
  );
}

/** Single icon button that flips between light and dark. */
export function ThemeToggleButton() {
  const { pref, set } = useTheme();
  const [dark, setDark] = useState(false);
  useEffect(() => {
    setDark(document.documentElement.dataset.theme === "dark");
  }, [pref]);
  return (
    <Button
      variant="outline"
      size="icon"
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={() => set(dark ? "light" : "dark")}
    >
      {dark ? <Sun /> : <Moon />}
    </Button>
  );
}
