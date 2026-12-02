import { getDb } from "@/lib/server/db";
import { backupJson } from "@/lib/server/logic";
import { errorResponse, fileResponse } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await getDb();
    const name = `choir-backup-${new Date().toISOString().slice(0, 10)}.json`;
    return fileResponse(await backupJson(db), name, "application/json");
  } catch (err) {
    return errorResponse(err);
  }
}
