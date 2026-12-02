import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/server/db";
import { getActivity } from "@/lib/server/logic";
import { errorResponse } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** GET /api/activity?limit=100&before=<id> — newest first. */
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const limit = Math.min(500, Math.max(1, Number(sp.get("limit")) || 100));
    const before = Number(sp.get("before")) || undefined;
    return NextResponse.json(await getActivity(await getDb(), limit, before), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}
