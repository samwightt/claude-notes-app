import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
  sum,
  type SQL,
} from "drizzle-orm";
import { isUuid } from "../validation";
import type { Executor } from "../db/types";
import { DEFAULT_DENSITY, type Density } from "../../density";
import { DEFAULT_THEME, type Theme } from "../../theme";
import {
  itemEvents,
  itemSearchText,
  itemTags,
  items,
  shortcutOverrides,
  tags,
  userSettings,
} from "../db/schema";
import { USER_SOURCE, type ItemEventKind } from "../../item-events";
import type { DateFilter } from "../../grid/date-filter";

type NewItem = Omit<typeof items.$inferInsert, "userId">;
type NewEvent = { kind: ItemEventKind; source: string; message?: string | null };
type Runner = { execute(query: SQL): Promise<{ rows: unknown[] }> };
type Transactable = {
  transaction<T>(run: (tx: Executor) => Promise<T>): Promise<T>;
};
type NewTag = Omit<typeof tags.$inferInsert, "userId">;

const FUZZY_THRESHOLD = "0.4";
const MAX_SEARCH_TERMS = 8;

export function searchTerms(query: string) {
  return [...query.toLowerCase().matchAll(/[\p{L}\p{M}\p{N}]+/gu)]
    .map((match) => match[0])
    .slice(0, MAX_SEARCH_TERMS);
}

export const trashableKinds = ["image", "note", "link"] as const;
export const isTrashableKind = (kind: string): kind is (typeof trashableKinds)[number] =>
  (trashableKinds as readonly string[]).includes(kind);

export const boardItemKinds = ["image", "note", "link"] as const;
export const isBoardKind = (kind: string): kind is (typeof boardItemKinds)[number] =>
  (boardItemKinds as readonly string[]).includes(kind);

const boardKinds = inArray(items.kind, boardItemKinds);
const detailKinds = boardKinds;
const trashKinds = inArray(items.kind, trashableKinds);

const dateColumns = {
  uploaded: items.createdAt,
  changed: items.updatedAt,
  taken: items.capturedAt,
} as const;

function dateConditions({ field, from, to }: DateFilter) {
  const column = dateColumns[field];
  const range = [from && gte(column, from), to && lt(column, to)].filter((c) => !!c);
  if (field !== "taken" || range.length === 0) return range;
  return [...range, eq(items.kind, "image"), isNotNull(column)];
}

function dateOrder({ field, sort }: DateFilter) {
  const column = dateColumns[field];
  const direction = sort === "oldest" ? asc : desc;
  return [
    field === "taken"
      ? sql`${column} ${sql.raw(direction === asc ? "asc" : "desc")} nulls last`
      : direction(column),
    direction(items.id),
  ];
}

export function library(db: Executor, userId: string) {
  if (!userId) throw new Error("A library needs a user id");
  const live = isNull(items.deletedAt);
  const hasTag = (name: string) =>
    exists(
      db
        .select({ one: sql`1` })
        .from(itemTags)
        .innerJoin(tags, eq(tags.id, itemTags.tagId))
        .where(
          and(
            eq(itemTags.itemId, items.id),
            eq(tags.userId, userId),
            sql`lower(${tags.name}) = lower(${name})`,
          ),
        ),
    );
  const touch = (id: string) =>
    db
      .update(items)
      .set({ updatedAt: new Date() })
      .where(and(eq(items.userId, userId), eq(items.id, id)));
  const itemExists = async (id: string) => {
    if (!isUuid(id)) return false;
    const [row] = await db
      .select({ id: items.id })
      .from(items)
      .where(and(eq(items.userId, userId), eq(items.id, id), live))
      .limit(1);
    return Boolean(row);
  };
  const recordEvent = async (itemId: string, event: NewEvent, at: Date = new Date()) => {
    if (!isUuid(itemId)) return false;
    const result = await (db as unknown as Runner).execute(sql`
      insert into "item_events" ("userId", "itemId", "kind", "source", "message", "createdAt")
      select ${userId}, "id", ${event.kind}, ${event.source}, ${event.message ?? null}, ${at.toISOString()}::timestamptz
      from "items"
      where "id" = ${itemId} and "userId" = ${userId}
      returning "id"
    `);
    return result.rows.length > 0;
  };
  return {
    userId,
    items: {
      live,
      owned: (extra?: SQL) => and(eq(items.userId, userId), extra),
      async find(id: string) {
        if (!isUuid(id)) return null;
        const [row] = await db
          .select()
          .from(items)
          .where(and(eq(items.userId, userId), eq(items.id, id)))
          .limit(1);
        return row ?? null;
      },
      async findLive(ids: string[]) {
        const valid = ids.filter((id) => isUuid(id));
        if (valid.length === 0) return [];
        return db
          .select()
          .from(items)
          .where(and(eq(items.userId, userId), live, inArray(items.id, valid)));
      },
      list: () =>
        db
          .select()
          .from(items)
          .where(and(eq(items.userId, userId), live))
          .orderBy(desc(items.createdAt)),
      listLinks: () =>
        db
          .select()
          .from(items)
          .where(and(eq(items.userId, userId), eq(items.kind, "link"), live))
          .orderBy(desc(items.createdAt), desc(items.id)),
      findLinksByUrl: (normalizedUrl: string) =>
        db
          .select()
          .from(items)
          .where(
            and(
              eq(items.userId, userId),
              eq(items.kind, "link"),
              eq(items.normalizedUrl, normalizedUrl),
            ),
          )
          .orderBy(desc(items.createdAt), desc(items.id)),
      async search(query: string, { limit, offset }: { limit: number; offset: number }) {
        const terms = searchTerms(query);
        if (terms.length === 0) return { items: [], total: 0 };
        const text = terms.join(" ");
        const tsQuery = sql`to_tsquery('simple', ${terms.map((term) => `${term}:*`).join(" & ")})`;
        const vector = sql`to_tsvector('simple', ${itemSearchText})`;
        const tagCondition = or(
          ...terms.flatMap((term) => [
            sql`lower(${tags.name}) like ${`${term}%`}`,
            sql`${term} <% ${tags.name}`,
          ]),
        );
        const textMatch = and(
          ...terms.map((term) =>
            or(
              sql`${vector} @@ to_tsquery('simple', ${`${term}:*`})`,
              sql`${term} <% ${itemSearchText}`,
            ),
          ),
        );
        const textIds = db
          .select({ id: items.id })
          .from(items)
          .where(and(eq(items.userId, userId), textMatch));
        const tagIds = db
          .select({ id: itemTags.itemId })
          .from(itemTags)
          .innerJoin(tags, eq(tags.id, itemTags.tagId))
          .where(and(eq(tags.userId, userId), tagCondition));
        const where = and(
          eq(items.userId, userId),
          boardKinds,
          live,
          inArray(items.id, textIds.union(tagIds)),
        );
        const tagBoost = exists(
          db
            .select({ one: sql`1` })
            .from(itemTags)
            .innerJoin(tags, eq(tags.id, itemTags.tagId))
            .where(and(eq(itemTags.itemId, items.id), eq(tags.userId, userId), tagCondition)),
        );
        const score = sql`(ts_rank(${vector}, ${tsQuery}) + word_similarity(${text}, ${itemSearchText}) + case when ${tagBoost} then 0.5 else 0 end)`;
        return (db as unknown as Transactable).transaction(async (tx) => {
          const runner = tx as unknown as Runner;
          const { rows: before } = await runner.execute(
            sql`select current_setting('pg_trgm.word_similarity_threshold') as value`,
          );
          await runner.execute(
            sql`select set_config('pg_trgm.word_similarity_threshold', ${FUZZY_THRESHOLD}, true)`,
          );
          const rows = await tx
            .select()
            .from(items)
            .where(where)
            .orderBy(desc(score), desc(items.createdAt), desc(items.id))
            .limit(limit)
            .offset(offset);
          const [{ total }] = await tx.select({ total: count() }).from(items).where(where);
          await runner.execute(
            sql`select set_config('pg_trgm.word_similarity_threshold', ${(before[0] as { value: string }).value}, true)`,
          );
          return { items: rows, total };
        });
      },
      async countBoard(filter?: DateFilter, tag?: string | null) {
        const rows = await db
          .select({ kind: items.kind, total: count() })
          .from(items)
          .where(
            and(
              eq(items.userId, userId),
              boardKinds,
              live,
              ...(filter ? dateConditions(filter) : []),
              ...(tag ? [hasTag(tag)] : []),
            ),
          )
          .groupBy(items.kind);
        const totalOf = (kind: string) => rows.find((row) => row.kind === kind)?.total ?? 0;
        const images = totalOf("image");
        const notes = totalOf("note");
        const links = totalOf("link");
        return { images, notes, links, total: images + notes + links };
      },
      listBoard: ({
        limit,
        offset,
        filter,
        tag,
      }: {
        limit: number;
        offset: number;
        filter?: DateFilter;
        tag?: string | null;
      }) =>
        db
          .select()
          .from(items)
          .where(
            and(
              eq(items.userId, userId),
              boardKinds,
              live,
              ...(filter ? dateConditions(filter) : []),
              ...(tag ? [hasTag(tag)] : []),
            ),
          )
          .orderBy(...(filter ? dateOrder(filter) : [desc(items.createdAt), desc(items.id)]))
          .limit(limit)
          .offset(offset),
      async neighbours(id: string) {
        const boardOrder = sql`(${items.createdAt}, ${items.id})`;
        const anchor = sql`(select "createdAt", "id" from "items" where "id" = ${id} and "userId" = ${userId})`;
        const board = and(eq(items.userId, userId), boardKinds, live);
        const viewable = and(board, detailKinds);
        const [newer] = await db
          .select({ id: items.id })
          .from(items)
          .where(and(viewable, sql`${boardOrder} > ${anchor}`))
          .orderBy(asc(items.createdAt), asc(items.id))
          .limit(1);
        const [older] = await db
          .select({ id: items.id })
          .from(items)
          .where(and(viewable, sql`${boardOrder} < ${anchor}`))
          .orderBy(desc(items.createdAt), desc(items.id))
          .limit(1);
        const [ahead] = await db
          .select({ total: count() })
          .from(items)
          .where(and(board, sql`${boardOrder} > ${anchor}`));
        return { newerId: newer?.id ?? null, olderId: older?.id ?? null, index: ahead.total };
      },
      async imageStrip(id: string, radius = 5) {
        const [current] = await db
          .select({ id: items.id })
          .from(items)
          .where(and(eq(items.userId, userId), eq(items.id, id), eq(items.kind, "image"), live));
        if (!current) return [];
        const imageOrder = sql`(${items.createdAt}, ${items.id})`;
        const anchor = sql`(select "createdAt", "id" from "items" where "id" = ${id} and "userId" = ${userId})`;
        const images = and(eq(items.userId, userId), eq(items.kind, "image"), live);
        const newer = await db
          .select({ id: items.id })
          .from(items)
          .where(and(images, sql`${imageOrder} > ${anchor}`))
          .orderBy(asc(items.createdAt), asc(items.id))
          .limit(radius);
        const older = await db
          .select({ id: items.id })
          .from(items)
          .where(and(images, sql`${imageOrder} < ${anchor}`))
          .orderBy(desc(items.createdAt), desc(items.id))
          .limit(radius);
        return [...newer.reverse(), current, ...older].map((row) => row.id);
      },
      async trash(id: string, now = new Date()) {
        if (!isUuid(id)) return false;
        const rows = await db
          .update(items)
          .set({ deletedAt: now })
          .where(
            and(
              eq(items.userId, userId),
              eq(items.id, id),
              trashKinds,
              live,
              isNull(items.groupId),
            ),
          )
          .returning({ id: items.id });
        return rows.length > 0;
      },
      async updateNoteBody(id: string, body: string) {
        if (!isUuid(id)) return false;
        const rows = await db
          .update(items)
          .set({ body })
          .where(and(eq(items.userId, userId), eq(items.id, id), eq(items.kind, "note"), live))
          .returning({ id: items.id });
        return rows.length > 0;
      },
      async updateLinkText(id: string, text: { title: string | null; body: string | null }) {
        if (!isUuid(id)) return false;
        const rows = await db
          .update(items)
          .set(text)
          .where(and(eq(items.userId, userId), eq(items.id, id), eq(items.kind, "link"), live))
          .returning({ id: items.id });
        return rows.length > 0;
      },
      async restore(id: string) {
        if (!isUuid(id)) return false;
        const rows = await db
          .update(items)
          .set({ deletedAt: null })
          .where(
            and(eq(items.userId, userId), eq(items.id, id), trashKinds, isNotNull(items.deletedAt)),
          )
          .returning({ id: items.id });
        return rows.length > 0;
      },
      listTrashed: () =>
        db
          .select()
          .from(items)
          .where(and(eq(items.userId, userId), trashKinds, isNotNull(items.deletedAt)))
          .orderBy(desc(items.deletedAt), desc(items.id)),
      purgeTrashedBefore: (cutoff: Date) =>
        db
          .delete(items)
          .where(and(eq(items.userId, userId), trashKinds, lt(items.deletedAt, cutoff)))
          .returning(),
      async insert(values: NewItem) {
        const [row] = await db
          .insert(items)
          .values({ ...values, userId })
          .returning();
        return row;
      },
    },
    events: {
      record: recordEvent,
      list(itemId: string) {
        if (!isUuid(itemId)) return Promise.resolve([]);
        return db
          .select()
          .from(itemEvents)
          .where(and(eq(itemEvents.userId, userId), eq(itemEvents.itemId, itemId)))
          .orderBy(asc(itemEvents.createdAt), asc(itemEvents.id));
      },
    },
    async usage() {
      const [row] = await db
        .select({
          originals: count(items.sizeBytes),
          originalBytes: sum(items.sizeBytes).mapWith(Number),
          displays: count(items.displaySizeBytes),
          displayBytes: sum(items.displaySizeBytes).mapWith(Number),
          thumbnails: count(items.thumbnailSizeBytes),
          thumbnailBytes: sum(items.thumbnailSizeBytes).mapWith(Number),
        })
        .from(items)
        .where(and(eq(items.userId, userId), eq(items.kind, "image")));
      const part = (count: number, bytes: number | null) => ({ count, bytes: bytes ?? 0 });
      const originals = part(row.originals, row.originalBytes);
      const displays = part(row.displays, row.displayBytes);
      const thumbnails = part(row.thumbnails, row.thumbnailBytes);
      return {
        originals,
        displays,
        thumbnails,
        totalBytes: originals.bytes + displays.bytes + thumbnails.bytes,
      };
    },
    settings: {
      async getTheme(): Promise<Theme> {
        const [row] = await db
          .select({ theme: userSettings.theme })
          .from(userSettings)
          .where(eq(userSettings.userId, userId));
        return row?.theme ?? DEFAULT_THEME;
      },
      async setTheme(theme: Theme) {
        await db
          .insert(userSettings)
          .values({ userId, theme })
          .onConflictDoUpdate({ target: userSettings.userId, set: { theme } });
      },
      async getDensity(): Promise<Density> {
        const [row] = await db
          .select({ density: userSettings.density })
          .from(userSettings)
          .where(eq(userSettings.userId, userId));
        return row?.density ?? DEFAULT_DENSITY;
      },
      async setDensity(density: Density) {
        await db
          .insert(userSettings)
          .values({ userId, density })
          .onConflictDoUpdate({ target: userSettings.userId, set: { density } });
      },
    },
    shortcuts: {
      async list() {
        const rows = await db
          .select({ actionId: shortcutOverrides.actionId, keys: shortcutOverrides.keys })
          .from(shortcutOverrides)
          .where(eq(shortcutOverrides.userId, userId));
        return Object.fromEntries(rows.map((row) => [row.actionId, row.keys]));
      },
      async set(actionId: string, keys: string[]) {
        await db
          .insert(shortcutOverrides)
          .values({ userId, actionId, keys })
          .onConflictDoUpdate({
            target: [shortcutOverrides.userId, shortcutOverrides.actionId],
            set: { keys },
          });
      },
      async reset(actionId: string) {
        await db
          .delete(shortcutOverrides)
          .where(
            and(eq(shortcutOverrides.userId, userId), eq(shortcutOverrides.actionId, actionId)),
          );
      },
      async resetAll() {
        await db.delete(shortcutOverrides).where(eq(shortcutOverrides.userId, userId));
      },
    },
    tags: {
      owned: (extra?: SQL) => and(eq(tags.userId, userId), extra),
      list: () => db.select().from(tags).where(eq(tags.userId, userId)).orderBy(tags.name),
      async insert(values: NewTag) {
        const [row] = await db
          .insert(tags)
          .values({ ...values, userId })
          .returning();
        return row;
      },
      async listWithCounts() {
        const liveBoardItem = and(eq(items.userId, userId), live, boardKinds);
        return db
          .select({ id: tags.id, name: tags.name, count: count(items.id) })
          .from(tags)
          .leftJoin(itemTags, eq(itemTags.tagId, tags.id))
          .leftJoin(items, and(eq(items.id, itemTags.itemId), liveBoardItem))
          .where(eq(tags.userId, userId))
          .groupBy(tags.id, tags.name)
          .orderBy(sql`lower(${tags.name})`);
      },
      async forItem(itemId: string) {
        if (!isUuid(itemId)) return [];
        return db
          .select({ id: tags.id, name: tags.name })
          .from(itemTags)
          .innerJoin(tags, eq(tags.id, itemTags.tagId))
          .innerJoin(items, eq(items.id, itemTags.itemId))
          .where(
            and(eq(items.userId, userId), eq(tags.userId, userId), eq(itemTags.itemId, itemId)),
          )
          .orderBy(tags.name);
      },
      async addToItem(itemId: string, rawName: string) {
        const name = rawName.trim();
        if (!name || !(await itemExists(itemId))) return null;
        await db.insert(tags).values({ name, userId }).onConflictDoNothing();
        const [tag] = await db
          .select()
          .from(tags)
          .where(and(eq(tags.userId, userId), sql`lower(${tags.name}) = lower(${name})`))
          .limit(1);
        const linked = await db
          .insert(itemTags)
          .values({ itemId, tagId: tag.id })
          .onConflictDoNothing()
          .returning();
        if (linked.length) {
          await touch(itemId);
          await recordEvent(itemId, { kind: "tag_added", source: USER_SOURCE, message: tag.name });
        }
        return { id: tag.id, name: tag.name };
      },
      async removeFromItem(itemId: string, tagId: string) {
        if (!isUuid(tagId) || !(await itemExists(itemId))) return false;
        const owned = db
          .select({ id: tags.id })
          .from(tags)
          .where(and(eq(tags.userId, userId), eq(tags.id, tagId)));
        const removed = await db
          .delete(itemTags)
          .where(and(eq(itemTags.itemId, itemId), inArray(itemTags.tagId, owned)))
          .returning();
        if (removed.length) await touch(itemId);
        return removed.length > 0;
      },
    },
  };
}

export type Library = ReturnType<typeof library>;
