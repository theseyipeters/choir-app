import { NextResponse, type NextRequest } from "next/server";
import { getDb, withLock } from "@/lib/server/db";
import { checkinSteps } from "@/lib/server/checkin";
import { NotFound } from "@/lib/server/logic";
import { errorResponse } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** Public (no passcode): POST /api/checkin/open | search | submit | visitor. See lib/server/checkin.ts. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ step: string }> }) {
  try {
    const step = checkinSteps[(await params).step];
    if (!step) throw new NotFound("Not found");
    const body = await req.json().catch(() => ({}));
    const db = await getDb();
    return NextResponse.json(await withLock(() => step(db, body)), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}
