import { parseDateFilter } from "./date-filter.js";
import { parsePage } from "./pagination.js";
import { parseTagFilter } from "./tag-filter.js";

export function parseBoardQuery(params: URLSearchParams) {
  return {
    page: parsePage(params.get("page")),
    filter: parseDateFilter(params),
    tag: parseTagFilter(params),
  };
}

export { boardHref } from "./board-href.js";
