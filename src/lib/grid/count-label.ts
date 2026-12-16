export function countLabel(counts: { images: number; notes: number; links?: number }) {
  const links = counts.links ?? 0;
  const total = counts.images + counts.notes + links;
  const noun = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  if (counts.notes === 0 && links === 0) return noun(counts.images, "image", "images");
  if (counts.images === 0 && links === 0) return noun(counts.notes, "note", "notes");
  if (counts.images === 0 && counts.notes === 0) return noun(links, "link", "links");
  return noun(total, "item", "items");
}

export function rangeLabel(
  counts: { images: number; notes: number; links?: number },
  page: number,
  pageSize: number,
) {
  const total = counts.images + counts.notes + (counts.links ?? 0);
  const label = countLabel(counts);
  if (total <= pageSize) return label;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);
  return `${start}–${end} of ${label}`;
}
