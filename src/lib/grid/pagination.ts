export const PAGE_SIZE = 60;

export type PageLink = number | "gap";

export function parsePage(raw: string | null) {
  if (raw === null || !/^\d+$/.test(raw)) return 1;
  const page = Number(raw);
  return Number.isSafeInteger(page) && page >= 1 ? page : 1;
}

export function pageCount(total: number, pageSize = PAGE_SIZE) {
  return Math.max(1, Math.ceil(total / pageSize));
}

export function pageHref(page: number, params?: URLSearchParams) {
  const next = new URLSearchParams(params);
  next.delete("page");
  if (page > 1) next.set("page", String(page));
  const query = next.toString();
  return query ? `/?${query}` : "/";
}

export function pageWindow(current: number, total: number, radius = 2): PageLink[] {
  const wanted = new Set([1, total]);
  for (let page = current - radius; page <= current + radius; page++) {
    if (page >= 1 && page <= total) wanted.add(page);
  }
  const links: PageLink[] = [];
  let previous = 0;
  for (const page of [...wanted].sort((a, b) => a - b)) {
    if (page - previous === 2) links.push(previous + 1);
    else if (page - previous > 2) links.push("gap");
    links.push(page);
    previous = page;
  }
  return links;
}
