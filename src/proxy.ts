import { NextResponse, type NextRequest } from "next/server";
import { HOSTED, hostedRoute } from "@/lib/hosted";
import { isLoopbackHost, isSameOrigin } from "@/lib/sources/http";

/**
 * One gate for every request. Khedma has no accounts, so it serves only this computer (Host must be localhost,
 * which also defeats DNS rebinding), and its API refuses cross-site calls (CSRF). The extension endpoint is
 * exempt from the same-site rule: the extension's requests are cross-site, and its own token guards it.
 * On a public server (hosted mode) only the public pages are answered: see `hostedRoute`.
 */
export function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (HOSTED) {
    const route = hostedRoute(path, req.method);
    if (route === "soon") return NextResponse.redirect(new URL("/soon", req.url));
    return route === "pass" ? NextResponse.next() : new NextResponse("Not found", { status: 404 });
  }
  if (!isLoopbackHost(req.headers.get("host"))) return new NextResponse("Khedma only answers on this computer: open it at http://localhost.", { status: 403 });
  if (path.startsWith("/api/") && !path.startsWith("/api/extension/") && !isSameOrigin(req)) return NextResponse.json({ error: "Cross-site request refused" }, { status: 403 });
  return NextResponse.next();
}
