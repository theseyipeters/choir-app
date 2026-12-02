import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/server/db";
import { currentCode } from "@/lib/server/checkin";
import { errorResponse } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** Admin only: GET /api/checkin-code?event=<id> — the code for the check-in QR right now. */
export async function GET(req: NextRequest) {
  try {
    const id = Number(req.nextUrl.searchParams.get("event"));
    return NextResponse.json({ ...(await currentCode(await getDb(), id)), now: Date.now() }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}
