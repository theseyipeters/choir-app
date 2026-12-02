import "server-only";
import { NextResponse } from "next/server";
import { NotFound, UserError } from "./logic";

export function errorResponse(err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  const status = err instanceof UserError ? 400 : err instanceof NotFound ? 404 : 500;
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export function fileResponse(body: string, filename: string, contentType: string) {
  return new Response(body, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
