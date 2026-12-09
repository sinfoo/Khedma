import { kvGet, kvSet } from "@/lib/db";
import { getDocStyle, setDocStyle } from "./doc-style-store";
import { MAIN_ID, MAX_VERSIONS, normalizeVersion, normalizeVersions, type CvVersion } from "./versions";

const KEY = "cv:versions";

/** Every CV version; the main one carries the shared document style (print page, PDF, DOCX). */
export function getVersions(): CvVersion[] {
  const list = normalizeVersions(kvGet<unknown>(KEY, []));
  list[0] = { ...list[0], style: getDocStyle() };
  return list;
}

/** Create or replace one version. False when the list is full. */
export function saveVersion(raw: unknown): CvVersion | null {
  const v = normalizeVersion(raw);
  const list = normalizeVersions(kvGet<unknown>(KEY, []));
  const i = list.findIndex((x) => x.id === v.id);
  if (i === -1 && list.length >= MAX_VERSIONS) return null;
  if (v.id === MAIN_ID) setDocStyle(v.style);
  if (i === -1) list.push(v);
  else list[i] = v;
  kvSet(KEY, list);
  return v;
}

export function deleteVersion(id: string): void {
  if (id === MAIN_ID) return;
  kvSet(KEY, normalizeVersions(kvGet<unknown>(KEY, [])).filter((v) => v.id !== id));
}
