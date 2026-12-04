/**
 * Hosted mode (KHEDMA_HOSTED=1): Khedma on a public server instead of one computer. Public pages are open to all;
 * the app, its API and its print pages need a signed-in account. Anything not listed is closed.
 */
export const HOSTED = process.env.KHEDMA_HOSTED === "1";

const PUBLIC_PAGES = new Set(["/", "/about", "/guide", "/login", "/signup", "/reset"]);
const PUBLIC_FILES = /^\/(?:_next\/|(?:icon\.svg|icon1\/\d+|apple-icon|opengraph-image|manifest\.webmanifest|favicon\.ico)$)/;
const under = (path: string, root: string) => path === root || path.startsWith(`${root}/`);

/**
 * What a hosted request gets: served, sent to sign-in, or a 404. `signedIn` is the session cookie's signature check
 * only; db() checks the account itself on every request.
 */
export function hostedRoute(path: string, method: string, signedIn: boolean): "pass" | "login" | "closed" {
  const read = method === "GET" || method === "HEAD";
  if (PUBLIC_FILES.test(path)) return read ? "pass" : "closed";
  // POST: the account forms and the language and theme switches are server actions posted to their page.
  if (PUBLIC_PAGES.has(path)) return read || method === "POST" ? "pass" : "closed";
  if (under(path, "/app")) return signedIn ? "pass" : read ? "login" : "closed";
  // The browser extension authenticates with a per-install token, not an account: local installs only for now.
  if (under(path, "/api/extension")) return "closed";
  if (under(path, "/api") || under(path, "/print")) return signedIn ? "pass" : "closed";
  return "closed";
}
