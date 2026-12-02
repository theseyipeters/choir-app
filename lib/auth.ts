// Shared-passcode sign-in. No accounts: anyone who knows CHOIR_PASSCODE can use the admin app.
// Runs in both the proxy and route handlers, so it only uses Web Crypto.

export const SESSION_COOKIE = "choir_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 90; // 90 days

export function passcode(): string {
  return process.env.CHOIR_PASSCODE?.trim() || "";
}

/**
 * Sign-in is on whenever a passcode is set. On Vercel it is always on: without a passcode the
 * app refuses to serve anything rather than exposing members' details.
 */
export function authEnabled(): boolean {
  return !!passcode() || !!process.env.VERCEL;
}

/** The cookie value for a signed-in browser. Changing the passcode signs everyone out. */
export async function sessionToken(code = passcode()): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(code), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode("choir-care-admin-v1"));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Constant-time string comparison. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function isSignedIn(cookie: string | undefined): Promise<boolean> {
  if (!passcode()) return !authEnabled();
  return !!cookie && safeEqual(cookie, await sessionToken());
}
