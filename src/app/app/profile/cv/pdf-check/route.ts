import { checkPdfText, pdfMissingLines } from "@/lib/cv/pdf-check";
import { MAX_CV_BYTES } from "@/lib/cv/source";

/**
 * Reads back the PDF the student saved from the studio, as an ATS would: unreadable text, lost lines, missing
 * contact, too many pages. Works online too: it needs the file, not a browser on the server.
 * POST multipart: file (the PDF), md (the CV as the studio shows it).
 */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const md = String(form?.get("md") ?? "").slice(0, 60_000);
  if (!(file instanceof File) || !file.size) return Response.json({ ok: false, error: "invalid" }, { status: 400 });
  if (file.size > MAX_CV_BYTES) return Response.json({ ok: false, error: "tooLarge" }, { status: 413 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-") return Response.json({ ok: false, error: "notPdf" }, { status: 400 });
  try {
    const { getDocumentProxy, extractText } = await import("unpdf");
    const pages = (await extractText(await getDocumentProxy(bytes), { mergePages: false })).text;
    // What the CV itself says is what the PDF must still carry.
    const name = md.split("\n").map((l) => l.replace(/[*#_\\]/g, "").trim()).find(Boolean) ?? "";
    const email = md.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/)?.[0] ?? "";
    const phone = md.match(/\+?\d[\d .-]{7,}\d/)?.[0] ?? "";
    const issues = checkPdfText(pages, { name: name.length <= 40 ? name : "", email, phone, maxPages: 2 });
    return Response.json({ ok: true, pages: pages.length, issues, missing: md ? pdfMissingLines(md, pages.join("\n")).slice(0, 12) : [] });
  } catch {
    return Response.json({ ok: false, error: "corrupt" }, { status: 422 });
  }
}
