import { getDict } from "@/lib/i18n/server";
import { toCsv } from "@/lib/repo/offers";
import { allBourses, listTracking } from "@/lib/bourses/store";

/** CSV of the tracked scholarships (same data as the "My applications" tab). UTF-8 with BOM so Excel reads accents. */
export async function GET() {
  const { t } = await getDict();
  const m = t.bourses2;
  const { programs, calls } = allBourses();
  const all = [...programs, ...calls];
  const body = listTracking().map((tr) => {
    const b = all.find((x) => x.id === tr.item);
    return [b?.name ?? tr.item, b?.provider ?? "", m.statuses[tr.status], b?.deadline ?? "", b?.url ?? "", tr.notes];
  });
  const date = new Date().toISOString().slice(0, 10);
  return new Response(`﻿${toCsv([m.mine.csvCols, ...body])}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="khedma-bourses-${date}.csv"`,
      "cache-control": "no-store",
    },
  });
}
