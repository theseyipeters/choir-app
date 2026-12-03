import { getDb, type Doc } from "@/lib/server/db";
import { errorResponse } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** GET /api/photo/<personId>?v=<version>: the person's photo. The version in the URL changes on each upload, so it can be cached. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = await getDb();
    const photo = await db.collection<Doc>("photos").findOne({ _id: Number((await params).id) });
    if (!photo) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
    return new Response(Buffer.from(photo.data, "base64"), {
      headers: { "Content-Type": photo.type, "Cache-Control": "private, max-age=31536000, immutable" },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
