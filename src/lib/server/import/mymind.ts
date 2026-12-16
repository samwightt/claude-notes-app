import { readdir, readFile, stat } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import { NOTE_MAX_LENGTH } from "../../notes/limits";
import { parseLinkUrl } from "../../link-url";
import type { Database } from "../db/types";
import { enqueueImageJobs } from "../jobs/enqueue-image";
import { enqueueFetchLink } from "../jobs/queue";
import { library } from "../library";
import type { ObjectStorage } from "../storage";
import { saveImageUpload } from "../uploads";
import { parseCards, type MyMindCard } from "./mymind-cards";

export interface ImportDeps {
  db: Database;
  storage: ObjectStorage;
  userId: string;
  enqueueImage?: (itemId: string, userId: string) => Promise<void>;
  enqueueLink?: (itemId: string, userId: string) => Promise<unknown>;
}

export interface ImportFailure {
  name: string;
  reason: string;
}

export interface ImportSummary {
  imported: number;
  skipped: number;
  failed: ImportFailure[];
}

const CARDS_FILE = "cards.csv";
const FILE_SOURCE_PREFIX = "mymind:file:";
const CARD_SOURCE_PREFIX = "mymind:card:";

function describe(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function noteBody(card: MyMindCard) {
  return [card.title, card.text].filter(Boolean).join("\n\n");
}

async function listFiles(dir: string) {
  const entries = await readdir(dir);
  const files: string[] = [];
  for (const entry of entries.sort()) {
    if (entry.startsWith(".") || entry.toLowerCase() === CARDS_FILE) continue;
    if ((await stat(join(dir, entry))).isFile()) files.push(entry);
  }
  return files;
}

async function readCards(dir: string) {
  const name = (await readdir(dir)).find((entry) => entry.toLowerCase() === CARDS_FILE);
  if (!name) return [];
  return parseCards(await readFile(join(dir, name), "utf8"));
}

export async function importMyMind(dir: string, deps: ImportDeps): Promise<ImportSummary> {
  const { db, storage, userId } = deps;
  const enqueueImage = deps.enqueueImage ?? enqueueImageJobs;
  const enqueueLink = deps.enqueueLink ?? enqueueFetchLink;
  const owned = library(db, userId);
  const done = await owned.items.importedSources();
  const summary: ImportSummary = { imported: 0, skipped: 0, failed: [] };
  const cards = await readCards(dir);
  const cardDates = new Map(cards.map((card) => [card.id, card.created]));
  const tag = async (itemId: string, name: string, tags: string[]) => {
    for (const tagName of tags) {
      await owned.tags.addToItem(itemId, tagName).catch((error: unknown) => {
        summary.failed.push({
          name,
          reason: `imported, but tag "${tagName}" failed: ${describe(error)}`,
        });
      });
    }
  };

  for (const file of await listFiles(dir)) {
    const source = `${FILE_SOURCE_PREFIX}${file}`;
    if (done.has(source)) {
      summary.skipped++;
      continue;
    }
    try {
      const bytes = await readFile(join(dir, file));
      const stem = basename(file, extname(file));
      const card = cards.find((c) => c.id === stem);
      const saved = await saveImageUpload({
        db,
        userId,
        storage,
        file: new File([bytes], file),
        imported: { source, createdAt: cardDates.get(stem) ?? null },
      });
      if (card) await tag(saved.id, file, card.tags);
      await enqueueImage(saved.id, userId).catch((error: unknown) => {
        summary.failed.push({
          name: file,
          reason: `imported, but queueing failed: ${describe(error)}`,
        });
      });
      done.add(source);
      summary.imported++;
    } catch (error) {
      summary.failed.push({ name: file, reason: describe(error) });
    }
  }

  const imageIds = new Set((await listFiles(dir)).map((f) => basename(f, extname(f))));
  const seen = new Set<string>();
  for (const card of cards) {
    if (seen.has(card.id)) {
      summary.failed.push({ name: `${CARDS_FILE} (${card.id})`, reason: "duplicate card id" });
      continue;
    }
    seen.add(card.id);
    const source = `${CARD_SOURCE_PREFIX}${card.id}`;
    const name = `${CARDS_FILE} (${card.id})`;
    if (done.has(source)) {
      summary.skipped++;
      continue;
    }
    if (!card.url && !noteBody(card)) {
      if (!imageIds.has(card.id)) summary.skipped++;
      continue;
    }
    try {
      const createdAt = card.created ?? undefined;
      let id: string;
      if (card.url) {
        const { url, normalizedUrl, host } = parseLinkUrl(card.url);
        const item = await owned.items.insert({
          kind: "link",
          url,
          normalizedUrl,
          title: card.title || host,
          body: card.text || null,
          fetchStatus: "pending",
          importSource: source,
          createdAt,
        });
        id = item.id;
        await Promise.resolve(enqueueLink(id, userId)).catch((error: unknown) => {
          summary.failed.push({
            name,
            reason: `imported, but queueing the fetch failed: ${describe(error)}`,
          });
        });
      } else {
        const body = noteBody(card);
        if (body.length > NOTE_MAX_LENGTH) throw new Error("note is longer than the limit");
        const item = await owned.items.insert({
          kind: "note",
          body,
          importSource: source,
          createdAt,
        });
        id = item.id;
      }
      await tag(id, name, card.tags);
      done.add(source);
      summary.imported++;
    } catch (error) {
      summary.failed.push({ name, reason: describe(error) });
    }
  }
  return summary;
}
