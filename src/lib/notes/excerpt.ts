export const EXCERPT_LENGTH = 280;
export const NAME_LENGTH = 60;
export const NOTE_MAX_LENGTH = 100_000;

export function noteExcerpt(body: string | null, length = EXCERPT_LENGTH) {
  const text = (body ?? "").trim();
  return text.length > length ? `${text.slice(0, length).trimEnd()}…` : text;
}

export function noteName(body: string | null, length = NAME_LENGTH) {
  const firstLine = (body ?? "").trim().split(/\r?\n/, 1)[0].trim();
  if (firstLine === "") return "Empty note";
  return firstLine.length > length ? `${firstLine.slice(0, length).trimEnd()}…` : firstLine;
}

export function noteRest(body: string | null, length = NAME_LENGTH) {
  const text = (body ?? "").trim();
  const [firstLine, ...rest] = text.split(/\r?\n/);
  if (firstLine.trim().length > length) return text;
  return rest.join("\n").trim();
}
