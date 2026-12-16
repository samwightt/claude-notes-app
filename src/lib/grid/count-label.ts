export type BoardCounts = {
  images: number;
  notes: number;
  links: number;
  groups: number;
  total: number;
};

export function boardCounts(parts: Partial<Omit<BoardCounts, "total">> = {}): BoardCounts {
  const { images = 0, notes = 0, links = 0, groups = 0 } = parts;
  return { images, notes, links, groups, total: images + notes + links + groups };
}

export function countLabel(counts: BoardCounts) {
  const { links, groups, total } = counts;
  const noun = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  if (groups > 0) return noun(total, "item", "items");
  if (counts.notes === 0 && links === 0) return noun(counts.images, "image", "images");
  if (counts.images === 0 && links === 0) return noun(counts.notes, "note", "notes");
  if (counts.images === 0 && counts.notes === 0) return noun(links, "link", "links");
  return noun(total, "item", "items");
}

export function rangeLabel(counts: BoardCounts, page: number, pageSize: number) {
  const { total } = counts;
  const label = countLabel(counts);
  if (total <= pageSize) return label;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);
  return `${start}–${end} of ${label}`;
}
