/**
 * Hosted mode (KHEDMA_HOSTED=1): Khedma on a public server instead of one computer. Until accounts exist, a hosted
 * server answers only the public pages; the app, its API and its data stay closed.
 */
export const HOSTED = process.env.KHEDMA_HOSTED === "1";

const PUBLIC_PAGES = new Set(["/", "/about", "/guide", "/soon"]);
const PUBLIC_FILES = /^\/(?:_next\/|(?:icon\.svg|icon1\/\d+|apple-icon|opengraph-image|manifest\.webmanifest|favicon\.ico)$)/;

/** What a hosted request gets: the page or file, the "opening soon" page, or a 404. Anything not listed is closed. */
export function hostedRoute(path: string, method: string): "pass" | "soon" | "closed" {
  const read = method === "GET" || method === "HEAD";
  if (PUBLIC_FILES.test(path)) return read ? "pass" : "closed";
  // ponytail: POST is open on public pages because the language and theme switches are server actions posted to the
  // page they sit on. Any other action reaches db(), which refuses in hosted mode. Narrow this once accounts land.
  if (PUBLIC_PAGES.has(path)) return read || method === "POST" ? "pass" : "closed";
  if (path === "/app" || path.startsWith("/app/")) return read ? "soon" : "closed";
  return "closed";
}
