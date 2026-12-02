import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, SESSION_MAX_AGE, passcode, safeEqual, sessionToken } from "@/lib/auth";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

/** POST /api/login { passcode } — sets the session cookie. */
export async function POST(req: NextRequest) {
  const expected = passcode();
  if (!expected) return NextResponse.json({ ok: true }, { headers: noStore });
  const body = await req.json().catch(() => ({}));
  const given = typeof body.passcode === "string" ? body.passcode.trim() : "";
  // Compare HMACs so the comparison doesn't leak the passcode's length.
  if (!safeEqual(await sessionToken(given || " "), await sessionToken(expected))) {
    // Slow down guessing.
    await new Promise((r) => setTimeout(r, 1000));
    return NextResponse.json({ error: "That passcode isn't right." }, { status: 401, headers: noStore });
  }
  const res = NextResponse.json({ ok: true }, { headers: noStore });
  res.cookies.set(SESSION_COOKIE, await sessionToken(expected), {
    httpOnly: true,
    secure: req.nextUrl.protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return res;
}
