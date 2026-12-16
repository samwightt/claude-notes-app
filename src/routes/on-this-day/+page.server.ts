import { requireUser } from "#lib/server/authz.js";
import { db } from "#lib/server/db/index.js";
import { library } from "#lib/server/library/index.js";
import { toBoardItem } from "#lib/grid/board-item.js";
import { groupByYear, localDay, monthDays, parseMemoryParams } from "#lib/memories/on-this-day.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals, url }) => {
  const user = requireUser(locals.user);
  const { tz, field } = parseMemoryParams(url.searchParams);
  const today = localDay(new Date(), tz);
  const rows = await library(db, user.id).items.onThisDay({
    field,
    tz,
    year: today.year,
    monthDays: monthDays(today),
  });
  const dated = rows.map((row) => ({
    date: (field === "taken" ? row.capturedAt : row.createdAt)!,
    item: toBoardItem(row),
  }));
  return {
    field,
    tz,
    hasTz: url.searchParams.has("tz"),
    groups: groupByYear(dated, today.year, tz).map((group) => ({
      yearsAgo: group.yearsAgo,
      label: group.label,
      items: group.items.map((entry) => entry.item),
    })),
  };
};
