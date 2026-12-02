import { NextResponse, type NextRequest } from "next/server";
import { getDb, withLock } from "@/lib/server/db";
import { actions, makeLog, NotFound } from "@/lib/server/logic";
import { errorResponse } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** POST /api/<group>/<verb>, e.g. /api/people/save, /api/sessions/create, /api/settings */
export async function POST(req: NextRequest, { params }: { params: Promise<{ action: string[] }> }) {
  try {
    const key = (await params).action.join("/");
    const handler = actions[key];
    if (!handler) throw new NotFound("Not found");
    const body = await req.json().catch(() => ({}));
    const db = await getDb();
    const result = await withLock(() => handler(db, body, makeLog(db, key)));
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}
