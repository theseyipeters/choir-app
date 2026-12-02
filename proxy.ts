import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, authEnabled, isSignedIn, passcode } from "@/lib/auth";

/** Pages and endpoints anyone can open without the passcode. */
const PUBLIC = ["/login", "/api/login"];
/** Self check-in: the member page and its steps (guarded by the rotating code instead). */
const PUBLIC_PREFIXES = ["/c/", "/api/checkin/"];

export async function proxy(req: NextRequest) {
  if (!authEnabled()) return NextResponse.next();
  const { pathname, search } = req.nextUrl;
  const isApi = pathname.startsWith("/api/");

  if (!passcode()) {
    const msg = "GPC Opic Choir is not set up yet: add a CHOIR_PASSCODE environment variable and redeploy.";
    return isApi
      ? NextResponse.json({ error: msg }, { status: 503 })
      : new NextResponse(msg, { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }

  if (PUBLIC.includes(pathname) || PUBLIC_PREFIXES.some((p) => pathname.startsWith(p))) return NextResponse.next();
  if (await isSignedIn(req.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();

  if (isApi) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Everything except Next's own static files, icons and the web app manifest.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|manifest.webmanifest).*)"],
};
