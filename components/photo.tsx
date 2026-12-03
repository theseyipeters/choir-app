"use client";

import { useRef, useState } from "react";
import { Camera, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "./person-badges";
import { cn } from "./ui";
import type { Person } from "@/lib/types";

/** Crops the middle square of an image file and shrinks it to `size`×`size` JPEG, as a data: URL (~20–40 KB). */
export async function shrinkImage(file: File, size = 320): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => {
      throw new Error("Couldn't open that image. Try a JPEG or PNG.");
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = Math.min(size, side);
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Avatar you can click to choose a photo. With `pending` (a data: URL not saved yet) it previews that instead.
 * `onPick` gets the shrunk data: URL; `onRemove` is offered when there's a photo.
 */
export function PhotoPicker({
  name,
  person,
  pending,
  onPick,
  onRemove,
  busy,
  compact,
  className,
}: {
  name: string;
  person?: Pick<Person, "id" | "photo"> | null;
  pending?: string | null;
  onPick: (dataUrl: string) => void;
  onRemove?: () => void;
  busy?: boolean;
  /** Small (40px) version for table rows: remove is a little × on the picture instead of a link. */
  compact?: boolean;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const has = !!pending || !!person?.photo;

  const choose = async (file?: File) => {
    if (!file) return;
    setReading(true);
    try {
      onPick(await shrinkImage(file));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setReading(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className={cn("relative flex shrink-0 flex-col items-center gap-1", className)}>
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={busy || reading}
        className="group relative rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60"
        aria-label={has ? `Change ${name}'s photo` : `Add a photo of ${name}`}
        title={has ? "Change photo" : "Add photo"}
      >
        {pending ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={pending} alt="" className={cn("rounded-full border object-cover", compact ? "size-10" : "size-16")} />
        ) : compact && !has ? (
          <span className="grid size-10 place-items-center rounded-full border border-dashed text-muted-foreground group-hover:border-foreground/40 group-hover:text-foreground">
            <Camera className="size-4" />
          </span>
        ) : (
          <Avatar name={name} person={person} className={compact ? "size-10 text-xs" : "size-16 text-base"} />
        )}
        {!(compact && !has) && (
          <span
            className={cn(
              "absolute -right-0.5 -bottom-0.5 grid place-items-center rounded-full border-2 border-card bg-foreground text-background transition-transform group-hover:scale-110",
              compact ? "size-4" : "size-6",
              (busy || reading) && "animate-pulse",
            )}
          >
            <Camera className={compact ? "size-2" : "size-3"} />
          </span>
        )}
      </button>
      {has && onRemove && compact && (
        <button
          type="button"
          onClick={onRemove}
          disabled={busy}
          aria-label={`Remove ${name}'s photo`}
          title="Remove photo"
          className="absolute -top-1 -left-1 grid size-4 place-items-center rounded-full border border-card bg-muted-foreground text-background hover:bg-destructive"
        >
          <X className="size-2.5" />
        </button>
      )}
      {has && onRemove && !compact && (
        <button
          type="button"
          onClick={onRemove}
          disabled={busy}
          className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-destructive"
        >
          <Trash2 className="size-3" /> Remove
        </button>
      )}
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => choose(e.target.files?.[0])} />
    </div>
  );
}
