type Counts = { images: number; notes: number; links?: number; groups?: number };

export function countLabel(counts: Counts) {
  const links = counts.links ?? 0;
  const groups = counts.groups ?? 0;
  const total = counts.images + counts.notes + links + groups;
  const noun = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  if (groups > 0) return noun(total, "item", "items");
  if (counts.notes === 0 && links === 0) return noun(counts.images, "image", "images");
  if (counts.images === 0 && links === 0) return noun(counts.notes, "note", "notes");
  if (counts.images === 0 && counts.notes === 0) return noun(links, "link", "links");
  return noun(total, "item", "items");
}

export function rangeLabel(counts: Counts, page: number, pageSize: number) {
  const total = counts.images + counts.notes + (counts.links ?? 0) + (counts.groups ?? 0);
  const label = countLabel(counts);
  if (total <= pageSize) return label;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);
  return `${start}–${end} of ${label}`;
}
