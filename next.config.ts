import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // E2E builds into its own folder so a running dev server (.next/dev) is never wiped.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Dev logs every Server Function call with its arguments; API keys saved in Settings must never reach the terminal.
  logging: { serverFunctions: false },
  // Native driver for the online databases: loaded from node_modules at run time, never bundled.
  serverExternalPackages: ["libsql"],
  // The OCR route reads its engine files from node_modules at run time; tracing cannot see those reads, so name them
  // or a hosted deployment serves 404s and scanned CVs cannot be read.
  outputFileTracingIncludes: {
    "/api/ocr/\\[\\.\\.\\.path\\]": [
      "./node_modules/tesseract.js/dist/worker.min.js",
      "./node_modules/tesseract.js-core/tesseract-core*lstm*",
      "./node_modules/@tesseract.js-data/{eng,fra}/4.0.0_best_int/*.gz",
      "./node_modules/pdfjs-dist/build/pdf.worker.min.mjs",
    ],
  },
  // Baseline hardening. Frames only from Khedma itself (the CV and letter previews are same-origin iframes).
  // ponytail: no script-src yet; Next's inline scripts and the OCR/PDF workers need nonces, a separate change.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), payment=()" },
        ],
      },
    ];
  },
  // Local-first app: every page reads the local SQLite DB, so nothing is
  // statically cacheable. Keep the classic dynamic rendering model.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
