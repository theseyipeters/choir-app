import { NextResponse } from "next/server";
import { getDb } from "@/lib/server/db";
import { getState } from "@/lib/server/logic";
import { errorResponse } from "@/lib/server/http";
import { authEnabled } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await getDb();
    return NextResponse.json({ ...(await getState(db)), auth: authEnabled() }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}
