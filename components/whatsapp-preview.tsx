import { Fragment, type ReactNode } from "react";
import { CheckCheck } from "lucide-react";
import { cn } from "./ui";

/** Render WhatsApp-style formatting: *bold*, _italic_, ~strike~. */
function formatLine(line: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(line))) {
    if (m.index > last) out.push(line.slice(last, m.index));
    const t = m[0];
    const inner = t.slice(1, -1);
    if (t[0] === "*") out.push(<strong key={k++}>{inner}</strong>);
    else if (t[0] === "_") out.push(<em key={k++}>{inner}</em>);
    else out.push(<s key={k++}>{inner}</s>);
    last = m.index + t.length;
  }
  if (last < line.length) out.push(line.slice(last));
  return out;
}

export function WhatsAppPreview({ text, className }: { text: string; className?: string }) {
  const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return (
    <div className={cn("chat-wall overflow-y-auto p-4", className)}>
      <div className="chat-bubble relative ml-auto w-fit max-w-[95%] rounded-xl rounded-tr-sm px-3.5 pt-2.5 pb-5 text-[13px] leading-relaxed shadow-sm">
        {text.split("\n").map((l, i) => (
          <Fragment key={i}>
            {l ? formatLine(l) : <span className="block h-2" />}
            {l && <br />}
          </Fragment>
        ))}
        <span className="absolute right-2.5 bottom-1.5 flex items-center gap-1 text-[10px] opacity-60">
          {now} <CheckCheck className="size-3.5" />
        </span>
      </div>
    </div>
  );
}
