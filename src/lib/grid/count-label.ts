export function countLabel(counts: { images: number; notes: number; links?: number }) {
  const links = counts.links ?? 0;
  const total = counts.images + counts.notes + links;
  const noun = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  if (counts.notes === 0 && links === 0) return noun(counts.images, "image", "images");
  if (counts.images === 0 && links === 0) return noun(counts.notes, "note", "notes");
  if (counts.images === 0 && counts.notes === 0) return noun(links, "link", "links");
  return noun(total, "item", "items");
}
