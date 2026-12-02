import type { NextRequest } from "next/server";
import { getDb } from "@/lib/server/db";
import { exportCsv } from "@/lib/server/logic";
import { errorResponse, fileResponse } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  try {
    const { kind } = await params;
    const db = await getDb();
    const [name, csv] = await exportCsv(db, kind, req.nextUrl.searchParams);
    return fileResponse(csv, name, "text/csv; charset=utf-8");
  } catch (err) {
    return errorResponse(err);
  }
}
