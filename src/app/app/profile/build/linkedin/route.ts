import { unzipEntry } from "@/lib/cv/zip";
import { fromLinkedin, LINKEDIN_FILES } from "@/lib/cv/linkedin-import";

const MAX_ZIP = 20 * 1024 * 1024;

/** POST multipart `file`: the LinkedIn data archive. Returns the builder answers it holds; the client merges them. */
export async function POST(req: Request) {
  const file = (await req.formData().catch(() => null))?.get("file");
  if (!(file instanceof File) || !file.size || file.size > MAX_ZIP) return Response.json({ ok: false }, { status: 400 });
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const files: Record<string, string> = {};
    for (const name of LINKEDIN_FILES) {
      const data = unzipEntry(bytes, name);
      if (data) files[name] = new TextDecoder().decode(data);
    }
    if (!Object.keys(files).length) return Response.json({ ok: false }, { status: 422 });
    return Response.json({ ok: true, found: fromLinkedin(files) });
  } catch {
    return Response.json({ ok: false }, { status: 422 });
  }
}
