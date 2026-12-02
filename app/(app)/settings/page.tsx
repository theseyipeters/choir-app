"use client";

import { useEffect, useRef, useState } from "react";
import { Church, DatabaseBackup, Download, FileSpreadsheet, HardDrive, Keyboard, LogOut, MapPin, Music2, ScrollText, SunMoon, Tag, Upload } from "lucide-react";
import { toast } from "sonner";
import { useData } from "@/components/app-state";
import { LabelManager } from "@/components/labels";
import { DEFAULT_VENUE } from "@/lib/types";
import { ThemeSwitch } from "@/components/theme";
import { Button, Card, CardContent, CardHeader, Field, Input, Kbd, PageHeader, buttonClass } from "@/components/ui";

export default function SettingsPage() {
  const { S, act, confirm } = useData();
  const [choir, setChoir] = useState(S.settings.choir_name ?? "");
  const [church, setChurch] = useState(S.settings.church_name ?? "");
  const [venue, setVenue] = useState(S.settings.default_venue || DEFAULT_VENUE);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView({ block: "start" });
  }, []);
  const dirty =
    choir !== (S.settings.choir_name ?? "") || church !== (S.settings.church_name ?? "") || venue !== (S.settings.default_venue || DEFAULT_VENUE);

  const restore = async (f: File) => {
    let data: unknown;
    try {
      data = JSON.parse(await f.text());
    } catch {
      toast.error("That file isn't valid JSON.");
      return;
    }
    const exported = (data as { exported?: string }).exported;
    if (
      await confirm({
        title: "Restore this backup?",
        description: `Everything currently in the app will be replaced with the backup${exported ? ` from ${exported.replace("T", " ")}` : ""}. Download a fresh backup first if you're unsure.`,
        confirmLabel: "Replace all data",
        destructive: true,
      })
    )
      await act("/api/restore", data, "Backup restored");
  };

  return (
    <>
      <PageHeader eyebrow="Preferences" title="Settings" description="Names used in WhatsApp messages, plus downloads and backups." />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader icon={<Music2 />} title="Choir details" description="Shown in message headings and attendance lists" />
          <CardContent className="space-y-4">
            <Field label="Choir name" hint="Used in Care Tuesday message headings">
              <Input icon={<Music2 />} value={choir} onChange={(e) => setChoir(e.target.value)} />
            </Field>
            <Field label="Church name" hint="Used at the top of attendance lists">
              <Input icon={<Church />} value={church} onChange={(e) => setChurch(e.target.value)} />
            </Field>
            <Field label="Rehearsal venue" hint="Used when you tap Start rehearsal">
              <Input icon={<MapPin />} value={venue} onChange={(e) => setVenue(e.target.value)} />
            </Field>
            <div className="flex items-center justify-end gap-3 pt-1">
              {dirty && <span className="text-xs text-muted-foreground">Unsaved changes</span>}
              <Button disabled={!dirty} onClick={() => act("/api/settings", { choir_name: choir, church_name: church, default_venue: venue.trim() || DEFAULT_VENUE }, "Saved")}>
                Save changes
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader icon={<Download />} title="Downloads" description="Spreadsheets open in Excel or Google Sheets" />
          <CardContent className="space-y-2">
            <DownloadRow href="/api/export/people" icon={<FileSpreadsheet />} title="People" desc="Everyone, with roles and voice parts" ext="CSV" />
            <DownloadRow href="/api/export/calllog" icon={<ScrollText />} title="Call log" desc="Every call outcome and note" ext="CSV" />
            <DownloadRow href="/api/backup" icon={<DatabaseBackup />} title="Full backup" desc="All data, for restoring later" ext="JSON" />
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader icon={<HardDrive />} title="Restore from backup" description="Replace all data with a backup file downloaded above" />
          <CardContent>
            <div className="flex flex-col gap-4 rounded-lg border border-dashed p-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="max-w-xl text-sm text-muted-foreground">
                Download a backup now and then and keep it somewhere safe.
              </p>
              <input
                ref={file}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) restore(f);
                }}
              />
              <Button variant="outline" onClick={() => file.current?.click()}>
                <Upload /> Choose backup file…
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card id="labels" className="scroll-mt-24 lg:col-span-2">
          <CardHeader icon={<Tag />} title="Labels" description="Tag people with labels like Chorister or AEJ Volunteers. Someone can have several." />
          <CardContent>
            <LabelManager />
          </CardContent>
        </Card>

        <Card>
          <CardHeader icon={<SunMoon />} title="Appearance" description="Light, dark, or follow this computer's setting" />
          <CardContent>
            <ThemeSwitch withLabels className="flex w-full sm:w-80" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader icon={<Keyboard />} title="Shortcuts" />
          <CardContent className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
            <span className="flex items-center gap-2">
              <Kbd>⌘</Kbd>
              <Kbd>K</Kbd> or <Kbd>/</Kbd> <span className="text-muted-foreground">Search anything</span>
            </span>
            <span className="flex items-center gap-2">
              <Kbd>↵</Kbd> <span className="text-muted-foreground">Save a note or reason</span>
            </span>
            <span className="flex items-center gap-2">
              <Kbd>esc</Kbd> <span className="text-muted-foreground">Close a panel</span>
            </span>
          </CardContent>
        </Card>

        {S.auth && (
          <Card>
            <CardHeader icon={<LogOut />} title="Sign out" description="Sign this device out. You'll need the admin passcode to get back in." />
            <CardContent>
              <Button
                variant="outline"
                onClick={async () => {
                  await fetch("/api/logout", { method: "POST" });
                  location.href = "/login";
                }}
              >
                <LogOut /> Sign out
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}

function DownloadRow({ href, icon, title, desc, ext }: { href: string; icon: React.ReactNode; title: string; desc: string; ext: string }) {
  return (
    <a href={href} className="group flex items-center gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/50">
      <span className="text-muted-foreground [&_svg]:size-[18px]">{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-sm font-semibold">
          {title}
          <span className="rounded-md bg-muted px-1.5 font-mono text-[10px] text-muted-foreground">{ext}</span>
        </div>
        <div className="text-xs text-muted-foreground">{desc}</div>
      </div>
      <span className={buttonClass("ghost", "icon-sm")}>
        <Download />
      </span>
    </a>
  );
}
