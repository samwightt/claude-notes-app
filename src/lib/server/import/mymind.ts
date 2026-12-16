import { readdir, readFile, stat } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import { errorMessage } from "../../error-message";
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

interface Run {
  dir: string;
  deps: ImportDeps;
  owned: ReturnType<typeof library>;
  done: Set<string>;
  summary: ImportSummary;
  cards: MyMindCard[];
}

const fail = (run: Run, name: string, reason: string) => run.summary.failed.push({ name, reason });

async function tagItem(run: Run, itemId: string, name: string, tags: string[]) {
  for (const tagName of tags) {
    await run.owned.tags.addToItem(itemId, tagName).catch((error: unknown) => {
      fail(run, name, `imported, but tag "${tagName}" failed: ${errorMessage(error)}`);
    });
  }
}

function alreadyImported(run: Run, source: string) {
  if (!run.done.has(source)) return false;
  run.summary.skipped++;
  return true;
}

function recordImported(run: Run, source: string) {
  run.done.add(source);
  run.summary.imported++;
}

async function importFile(run: Run, file: string) {
  const { db, storage, userId } = run.deps;
  const source = `${FILE_SOURCE_PREFIX}${file}`;
  if (alreadyImported(run, source)) return;
  try {
    const bytes = await readFile(join(run.dir, file));
    const stem = basename(file, extname(file));
    const card = run.cards.find((candidate) => candidate.id === stem);
    const saved = await saveImageUpload({
      db,
      userId,
      storage,
      file: new File([bytes], file),
      imported: { source, createdAt: card?.created ?? null },
    });
    if (card) await tagItem(run, saved.id, file, card.tags);
    const enqueue = run.deps.enqueueImage ?? enqueueImageJobs;
    await enqueue(saved.id, userId).catch((error: unknown) => {
      fail(run, file, `imported, but queueing failed: ${errorMessage(error)}`);
    });
    recordImported(run, source);
  } catch (error) {
    fail(run, file, errorMessage(error));
  }
}

async function importLinkCard(run: Run, card: MyMindCard, source: string, name: string) {
  const { url, normalizedUrl, host } = parseLinkUrl(card.url);
  const item = await run.owned.items.insert({
    kind: "link",
    url,
    normalizedUrl,
    title: card.title || host,
    body: card.text || null,
    fetchStatus: "pending",
    importSource: source,
    createdAt: card.created ?? undefined,
  });
  const enqueue = run.deps.enqueueLink ?? enqueueFetchLink;
  await Promise.resolve(enqueue(item.id, run.deps.userId)).catch((error: unknown) => {
    fail(run, name, `imported, but queueing the fetch failed: ${errorMessage(error)}`);
  });
  return item.id;
}

async function importNoteCard(run: Run, card: MyMindCard, source: string) {
  const body = noteBody(card);
  if (body.length > NOTE_MAX_LENGTH) throw new Error("note is longer than the limit");
  const item = await run.owned.items.insert({
    kind: "note",
    body,
    importSource: source,
    createdAt: card.created ?? undefined,
  });
  return item.id;
}

async function importCard(run: Run, card: MyMindCard, imageIds: Set<string>) {
  const source = `${CARD_SOURCE_PREFIX}${card.id}`;
  const name = `${CARDS_FILE} (${card.id})`;
  if (alreadyImported(run, source)) return;
  if (!card.url && !noteBody(card)) {
    if (!imageIds.has(card.id)) run.summary.skipped++;
    return;
  }
  try {
    const id = card.url
      ? await importLinkCard(run, card, source, name)
      : await importNoteCard(run, card, source);
    await tagItem(run, id, name, card.tags);
    recordImported(run, source);
  } catch (error) {
    fail(run, name, errorMessage(error));
  }
}

export async function importMyMind(dir: string, deps: ImportDeps): Promise<ImportSummary> {
  const owned = library(deps.db, deps.userId);
  const run: Run = {
    dir,
    deps,
    owned,
    done: await owned.items.importedSources(),
    summary: { imported: 0, skipped: 0, failed: [] },
    cards: await readCards(dir),
  };
  const files = await listFiles(dir);

  for (const file of files) await importFile(run, file);

  const imageIds = new Set(files.map((file) => basename(file, extname(file))));
  const seen = new Set<string>();
  for (const card of run.cards) {
    if (seen.has(card.id)) {
      fail(run, `${CARDS_FILE} (${card.id})`, "duplicate card id");
      continue;
    }
    seen.add(card.id);
    await importCard(run, card, imageIds);
  }
  return run.summary;
}
