export function boardHref(
  params: URLSearchParams | undefined,
  change: { page?: number; tag?: string | null },
) {
  const next = new URLSearchParams(params);
  next.delete("page");
  if ("tag" in change) {
    if (change.tag) next.set("tag", change.tag);
    else next.delete("tag");
  } else if (change.page && change.page > 1) {
    next.set("page", String(change.page));
  }
  const query = next.toString();
  return query ? `/?${query}` : "/";
}
