import { parseCsvRecords } from "./csv";

export interface MyMindCard {
  id: string;
  title: string;
  url: string;
  text: string;
  tags: string[];
  created: Date | null;
}

type CsvRecord = { [column: string]: string };

function pick(record: CsvRecord, names: string[]) {
  for (const name of names) {
    const value = record[name]?.trim();
    if (value) return value;
  }
  return "";
}

function parseDate(value: string) {
  if (!value) return null;
  const numeric = /^\d+$/.test(value) ? Number(value) : NaN;
  const date = new Date(
    Number.isFinite(numeric) ? (numeric < 1e11 ? numeric * 1000 : numeric) : value,
  );
  return Number.isNaN(date.getTime()) ? null : date;
}

export function parseCards(csv: string): MyMindCard[] {
  return parseCsvRecords(csv).map((record, index) => {
    const title = pick(record, ["title", "name"]);
    const url = pick(record, ["url", "link", "source"]);
    const text = [
      pick(record, ["content", "text", "body", "quote"]),
      pick(record, ["note", "notes"]),
    ]
      .filter(Boolean)
      .join("\n\n");
    return {
      id: pick(record, ["id", "card id", "uid"]) || `row-${index + 1}`,
      title,
      url,
      text,
      tags: pick(record, ["tags", "tag"])
        .split(/[,;]/)
        .map((tag) => tag.trim())
        .filter(Boolean),
      created: parseDate(pick(record, ["created", "created_at", "created at", "date", "added"])),
    };
  });
}
