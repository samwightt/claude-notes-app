export function countLabel(counts: { images: number; notes: number }) {
  const total = counts.images + counts.notes;
  const noun = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  if (counts.notes === 0) return noun(counts.images, "image", "images");
  if (counts.images === 0) return noun(counts.notes, "note", "notes");
  return noun(total, "item", "items");
}
