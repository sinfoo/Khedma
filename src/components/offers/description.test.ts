import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidElement, type ReactElement } from "react";
import { marker } from "./description";

test("marker highlights CV skills as whole words, longest first", () => {
  const m = marker(["React", "React Native", "C"]);
  const out = m("Stage React Native et React, pas Preact ni C++ ni Cobol") as (string | ReactElement<{ children: string }>)[];
  const marked = out.filter((e): e is ReactElement<{ children: string }> => isValidElement(e)).map((e) => e.props.children);
  assert.deepEqual(marked, ["React Native", "React"], "one-letter terms are skipped, Preact is not React");
  assert.equal(marker([])("rien"), "rien");
  assert.equal(m("Python only"), "Python only");
});
