import { NextResponse, type NextRequest } from "next/server";
import { HOSTED, hostedRoute } from "@/lib/hosted";
import { SESSION_COOKIE, SESSION_COOKIE_OPTIONS, previousSecret, readSession, renewSession, signSession } from "@/lib/auth";
import { isLoopbackHost, isSameOrigin } from "@/lib/sources/http";

/**
 * One gate for every request. On a laptop Khedma has no accounts, so it serves only this computer (Host must be
 * localhost, which also defeats DNS rebinding), and its API refuses cross-site calls (CSRF). The extension endpoint is
 * exempt from the same-site rule: the extension's requests are cross-site, and its own token guards it.
 * On a public server (hosted mode) see `hostedRoute`: public pages for all, the app for signed-in accounts.
 */
export function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (HOSTED) {
    const secret = process.env.AUTH_SECRET ?? "";
    const token = req.cookies.get(SESSION_COOKIE)?.value;
    const now = Date.now();
    const current = secret.length >= 32 && !!readSession(token, now, secret);
    // Signed with the secret before a rotation: still valid, and re-signed with the new one below.
    const old = !current && secret.length >= 32 && previousSecret() ? readSession(token, now, previousSecret()) : null;
    const signedIn = current || !!old;
    const route = hostedRoute(path, req.method, signedIn);
    if (route === "login") return NextResponse.redirect(new URL("/login", req.url));
    if (route === "closed") return new NextResponse("Not found", { status: 404 });
    if (path.startsWith("/api/") && !isSameOrigin(req)) return NextResponse.json({ error: "Cross-site request refused" }, { status: 403 });
    const res = NextResponse.next();
    // Sliding session: an active account stays signed in; the cookie is re-signed at most once a day. GET only, so it
    // never races a server action (POST) that signs out or replaces the session cookie.
    // App pages only: never on public files, whose responses may be cached.
    const app = req.method === "GET" && (path === "/app" || path.startsWith("/app/"));
    const fresh = !app ? null : old ? signSession(old.userId, old.stamp, now, secret) : current ? renewSession(token, now, secret) : null;
    if (fresh) res.cookies.set(SESSION_COOKIE, fresh, SESSION_COOKIE_OPTIONS);
    return res;
  }
  if (!isLoopbackHost(req.headers.get("host"))) return new NextResponse("Khedma only answers on this computer: open it at http://localhost.", { status: 403 });
  if (path.startsWith("/api/") && !path.startsWith("/api/extension/") && !isSameOrigin(req)) return NextResponse.json({ error: "Cross-site request refused" }, { status: 403 });
  return NextResponse.next();
}
