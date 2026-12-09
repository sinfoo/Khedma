import { test } from "node:test";
import assert from "node:assert/strict";
import { contrastRatio, DEFAULT_DOC_STYLE, DOC_ACCENTS, DOC_TEMPLATES, docFontFamily, fitSteps, normalizeDocStyle, TEMPLATE_INFO } from "./doc-style";

test("doc style keeps only known values", () => {
  assert.deepEqual(normalizeDocStyle({ template: "nope", accent: "red", size: 30, fit: "yes" }), { ...DEFAULT_DOC_STYLE, fit: false });
  assert.equal(normalizeDocStyle({ size: 9.74 }).size, 9.5);
});

test("fit shrinks density, then margins, then size down to 9pt", () => {
  const steps = fitSteps({ ...DEFAULT_DOC_STYLE, size: 10 });
  assert.deepEqual(steps, [{ "--doc-lh": "1.35", "--doc-gap": "4pt" }, { "--doc-mx": "12mm", "--doc-my": "10mm" }, { "--doc-fs": "9.5pt" }, { "--doc-fs": "9pt" }]);
  assert.deepEqual(fitSteps({ ...DEFAULT_DOC_STYLE, density: "compact", margins: "narrow", size: 9 }), []);
});

test("every accent reads on white and in grayscale print", () => {
  for (const c of DOC_ACCENTS) {
    assert.ok(contrastRatio(c) >= 4.5, `${c} on white`);
    // A grayscale printer keeps the luminance: check the gray the accent becomes.
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    const y = Math.round(0.299 * r + 0.587 * g + 0.114 * b).toString(16).padStart(2, "0");
    assert.ok(contrastRatio(`#${y}${y}${y}`) >= 4.5, `${c} in grayscale`);
  }
  assert.equal(docFontFamily({ template: "ats", font: "serif" }), "Arial");
  assert.deepEqual(Object.keys(TEMPLATE_INFO).sort(), [...DOC_TEMPLATES].sort());
});
