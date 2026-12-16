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
  ne,
  or,
  sql,
  sum,
  type SQL,
} from "drizzle-orm";
import { isUuid } from "../validation";
import type { Executor } from "../db/types";
import { DEFAULT_DENSITY, type Density } from "../../density";
import { DEFAULT_THEME, type Theme } from "../../theme";
import { DEFAULT_BOARD_VIEW, type BoardView } from "../../grid/board-view";
import {
  itemEvents,
  itemSearchText,
  itemTags,
  items,
  shortcutOverrides,
  tagAliases,
  tagParents,
  tags,
  userSettings,
} from "../db/schema";
import { USER_SOURCE, type ItemEventKind } from "../../item-events";
import type { DateFilter } from "../../grid/date-filter";

export type GroupSummary = { count: number; coverId: string | null; coverFailed: boolean };

type NewItem = Omit<typeof items.$inferInsert, "userId">;
type NewEvent = { kind: ItemEventKind; source: string; message?: string | null };
type Runner = { execute(query: SQL): Promise<{ rows: unknown[] }> };
type Transactable = {
  transaction<T>(run: (tx: Executor) => Promise<T>): Promise<T>;
};
type NewTag = Omit<typeof tags.$inferInsert, "userId">;

type TagRef = { id: string; name: string };

async function tagClosureIn(
  executor: Executor,
  userId: string,
  tagId: string,
  direction: "descendants" | "ancestors",
): Promise<TagRef[]> {
  if (!isUuid(tagId)) return [];
  const [from, to] =
    direction === "descendants"
      ? ([tagParents.parentId, tagParents.childId] as const)
      : ([tagParents.childId, tagParents.parentId] as const);
  const { rows } = await (executor as unknown as Runner).execute(sql`
    with recursive reach(id) as (
      select ${to} from ${tagParents} where ${from} = ${tagId} and ${tagParents.userId} = ${userId}
      union
      select ${to} from ${tagParents} join reach on ${from} = reach.id where ${tagParents.userId} = ${userId}
    )
    select ${tags.id} as id, ${tags.name} as name from ${tags}
    join reach on reach.id = ${tags.id}
    where ${tags.userId} = ${userId} and ${tags.id} <> ${tagId}
    order by lower(${tags.name})
  `);
  return rows as TagRef[];
}

function tagNeighbours(
  executor: Executor,
  userId: string,
  tagId: string,
  direction: "parents" | "children",
): Promise<TagRef[]> {
  if (!isUuid(tagId)) return Promise.resolve([]);
  const [from, to] =
    direction === "parents"
      ? ([tagParents.childId, tagParents.parentId] as const)
      : ([tagParents.parentId, tagParents.childId] as const);
  return executor
    .select({ id: tags.id, name: tags.name })
    .from(tagParents)
    .innerJoin(tags, eq(tags.id, to))
    .where(and(eq(tagParents.userId, userId), eq(tags.userId, userId), eq(from, tagId)))
    .orderBy(sql`lower(${tags.name})`);
}

const FUZZY_THRESHOLD = "0.4";
const MAX_SEARCH_TERMS = 8;

export function searchTerms(query: string) {
  return [...query.toLowerCase().matchAll(/[\p{L}\p{M}\p{N}]+/gu)]
    .map((match) => match[0])
    .slice(0, MAX_SEARCH_TERMS);
}

export const libraryKinds = ["image", "note", "link"] as const;
export const isLibraryKind = (kind: string): kind is (typeof libraryKinds)[number] =>
  (libraryKinds as readonly string[]).includes(kind);

const libraryKind = inArray(items.kind, libraryKinds);
const liveMemberExists = sql`exists (select 1 from "items" "member" where "member"."groupId" = ${items.id} and "member"."userId" = ${items.userId} and "member"."deletedAt" is null)`;
const boardCells = and(
  inArray(items.kind, [...libraryKinds, "set"]),
  isNull(items.groupId),
  or(ne(items.kind, "set"), liveMemberExists),
);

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
  const oldest = sort === "oldest";
  const direction = oldest ? asc : desc;
  return [
    field === "taken"
      ? sql`${column} ${sql.raw(oldest ? "asc" : "desc")} nulls last`
      : direction(column),
    direction(items.id),
  ];
}

export function library(db: Executor, userId: string) {
  if (!userId) throw new Error("A library needs a user id");
  const live = isNull(items.deletedAt);
  const ownedLive = (...extra: (SQL | undefined)[]) =>
    and(eq(items.userId, userId), live, ...extra);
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
            or(
              sql`lower(${tags.name}) = lower(${name})`,
              inArray(
                tags.id,
                db
                  .select({ id: tagAliases.tagId })
                  .from(tagAliases)
                  .where(
                    and(
                      eq(tagAliases.userId, userId),
                      sql`lower(${tagAliases.alias}) = lower(${name})`,
                    ),
                  ),
              ),
            ),
          ),
        ),
    );
  const findTag = async (name: string) => {
    const [direct] = await db
      .select()
      .from(tags)
      .where(and(eq(tags.userId, userId), sql`lower(${tags.name}) = lower(${name})`))
      .limit(1);
    if (direct) return direct;
    const [viaAlias] = await db
      .select({ tag: tags })
      .from(tagAliases)
      .innerJoin(tags, eq(tags.id, tagAliases.tagId))
      .where(
        and(
          eq(tagAliases.userId, userId),
          eq(tags.userId, userId),
          sql`lower(${tagAliases.alias}) = lower(${name})`,
        ),
      )
      .limit(1);
    return viaAlias?.tag ?? null;
  };
  const boardCondition = (filter?: DateFilter, tag?: string | null, cells = false) =>
    ownedLive(
      cells && !tag ? boardCells : libraryKind,
      ...(filter ? dateConditions(filter) : []),
      ...(tag ? [hasTag(tag)] : []),
    );
  const keyset = sql`(${items.createdAt}, ${items.id})`;
  const adjacent = async (id: string, scope: SQL | undefined, limit: number) => {
    const anchor = sql`(select "createdAt", "id" from "items" where "id" = ${id} and "userId" = ${userId})`;
    const newer = await db
      .select({ id: items.id })
      .from(items)
      .where(and(scope, sql`${keyset} > ${anchor}`))
      .orderBy(asc(items.createdAt), asc(items.id))
      .limit(limit);
    const older = await db
      .select({ id: items.id })
      .from(items)
      .where(and(scope, sql`${keyset} < ${anchor}`))
      .orderBy(desc(items.createdAt), desc(items.id))
      .limit(limit);
    return { anchor, newer: newer.map((row) => row.id), older: older.map((row) => row.id) };
  };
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
      .where(ownedLive(eq(items.id, id)))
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
      async onThisDay({
        field,
        tz,
        year,
        monthDays,
        limit = 500,
      }: {
        field: "uploaded" | "taken";
        tz: number;
        year: number;
        monthDays: string[];
        limit?: number;
      }) {
        const column = dateColumns[field];
        const local = sql`((${column} at time zone 'UTC') + make_interval(mins => ${tz}::int))`;
        return db
          .select()
          .from(items)
          .where(
            and(
              eq(items.userId, userId),
              libraryKind,
              live,
              isNotNull(column),
              ...(field === "taken" ? [eq(items.kind, "image")] : []),
              inArray(sql`to_char(${local}, 'MM-DD')`, monthDays),
              sql`extract(year from ${local}) < ${year}`,
            ),
          )
          .orderBy(desc(column), desc(items.id))
          .limit(limit);
      },
      async importedSources() {
        const rows = await db
          .select({ source: items.importSource })
          .from(items)
          .where(and(eq(items.userId, userId), isNotNull(items.importSource)));
        return new Set(rows.map((row) => row.source!));
      },
      async findLive(ids: string[]) {
        const valid = ids.filter((id) => isUuid(id));
        if (valid.length === 0) return [];
        return db
          .select()
          .from(items)
          .where(ownedLive(inArray(items.id, valid)));
      },
      list: () => db.select().from(items).where(ownedLive()).orderBy(desc(items.createdAt)),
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
          libraryKind,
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
          .where(boardCondition(filter, tag, true))
          .groupBy(items.kind);
        const totalOf = (kind: string) => rows.find((row) => row.kind === kind)?.total ?? 0;
        const images = totalOf("image");
        const notes = totalOf("note");
        const links = totalOf("link");
        const groups = totalOf("set");
        return { images, notes, links, groups, total: images + notes + links + groups };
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
          .where(boardCondition(filter, tag, true))
          .orderBy(...(filter ? dateOrder(filter) : [desc(items.createdAt), desc(items.id)]))
          .limit(limit)
          .offset(offset),
      async groupSummaries(groupIds: string[]) {
        const ids = groupIds.filter(isUuid);
        if (ids.length === 0) return new Map<string, GroupSummary>();
        const members = and(
          eq(items.userId, userId),
          live,
          eq(items.kind, "image"),
          inArray(items.groupId, ids),
        );
        const counts = await db
          .select({ groupId: items.groupId, count: count() })
          .from(items)
          .where(members)
          .groupBy(items.groupId);
        const covers = await db
          .selectDistinctOn([items.groupId], {
            groupId: items.groupId,
            coverId: items.id,
            thumbnailError: items.thumbnailError,
          })
          .from(items)
          .where(members)
          .orderBy(items.groupId, asc(items.position), asc(items.createdAt), asc(items.id));
        return new Map<string, GroupSummary>(
          counts.map((row) => {
            const cover = covers.find((c) => c.groupId === row.groupId);
            return [
              row.groupId!,
              {
                count: row.count,
                coverId: cover?.coverId ?? null,
                coverFailed: !!cover?.thumbnailError,
              },
            ];
          }),
        );
      },
      async neighbours(id: string) {
        const { anchor, newer, older } = await adjacent(id, boardCondition(), 1);
        const [ahead] = await db
          .select({ total: count() })
          .from(items)
          .where(and(boardCondition(), sql`${keyset} > ${anchor}`));
        const [all] = await db.select({ total: count() }).from(items).where(boardCondition());
        return {
          newerId: newer[0] ?? null,
          olderId: older[0] ?? null,
          index: ahead.total,
          total: all.total,
        };
      },
      async imageStrip(id: string, radius = 5) {
        const images = ownedLive(eq(items.kind, "image"));
        const [current] = await db
          .select({ id: items.id })
          .from(items)
          .where(and(images, eq(items.id, id)));
        if (!current) return [];
        const { newer, older } = await adjacent(id, images, radius);
        return [...newer.reverse(), current.id, ...older];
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
              libraryKind,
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
          .where(ownedLive(eq(items.id, id), eq(items.kind, "note")))
          .returning({ id: items.id });
        return rows.length > 0;
      },
      async updateLinkText(id: string, text: { title: string | null; body: string | null }) {
        if (!isUuid(id)) return false;
        const rows = await db
          .update(items)
          .set(text)
          .where(ownedLive(eq(items.id, id), eq(items.kind, "link")))
          .returning({ id: items.id });
        return rows.length > 0;
      },
      async updateImageText(id: string, text: { title: string | null; body: string | null }) {
        if (!isUuid(id)) return false;
        const rows = await db
          .update(items)
          .set(text)
          .where(and(eq(items.userId, userId), eq(items.id, id), eq(items.kind, "image"), live))
          .returning({ id: items.id });
        return rows.length > 0;
      },
      async restore(id: string) {
        if (!isUuid(id)) return false;
        const rows = await db
          .update(items)
          .set({ deletedAt: null })
          .where(
            and(
              eq(items.userId, userId),
              eq(items.id, id),
              libraryKind,
              isNotNull(items.deletedAt),
            ),
          )
          .returning({ id: items.id });
        return rows.length > 0;
      },
      listTrashed: () =>
        db
          .select()
          .from(items)
          .where(and(eq(items.userId, userId), libraryKind, isNotNull(items.deletedAt)))
          .orderBy(desc(items.deletedAt), desc(items.id)),
      purgeTrashedBefore: (cutoff: Date) =>
        db
          .delete(items)
          .where(and(eq(items.userId, userId), libraryKind, lt(items.deletedAt, cutoff)))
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
    async itemCount() {
      const [row] = await db.select({ total: count() }).from(items).where(eq(items.userId, userId));
      return row?.total ?? 0;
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
      async getBoardView(): Promise<BoardView> {
        const [row] = await db
          .select({ boardView: userSettings.boardView })
          .from(userSettings)
          .where(eq(userSettings.userId, userId));
        return row?.boardView ?? DEFAULT_BOARD_VIEW;
      },
      async setBoardView(boardView: BoardView) {
        await db
          .insert(userSettings)
          .values({ userId, boardView })
          .onConflictDoUpdate({ target: userSettings.userId, set: { boardView } });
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
        if (await findTag(values.name.trim())) throw new Error("That name is already in use");
        const [row] = await db
          .insert(tags)
          .values({ ...values, userId })
          .returning();
        return row;
      },
      async resolveName(rawName: string) {
        const name = rawName.trim();
        return (await findTag(name))?.name ?? name;
      },
      async suggestions() {
        const names = await db
          .select({ name: tags.name })
          .from(tags)
          .where(eq(tags.userId, userId));
        const aliases = await db
          .select({ name: tagAliases.alias })
          .from(tagAliases)
          .where(eq(tagAliases.userId, userId));
        return [...names, ...aliases].map((row) => row.name).sort((a, b) => a.localeCompare(b));
      },
      aliasesFor: (tagId: string) =>
        db
          .select({ id: tagAliases.id, alias: tagAliases.alias })
          .from(tagAliases)
          .where(and(eq(tagAliases.userId, userId), eq(tagAliases.tagId, tagId)))
          .orderBy(tagAliases.alias),
      async addAlias(tagId: string, rawAlias: string) {
        const alias = rawAlias.trim();
        if (!alias) return { ok: false as const, reason: "empty" as const };
        if (!isUuid(tagId)) return { ok: false as const, reason: "not-found" as const };
        const [tag] = await db
          .select({ id: tags.id })
          .from(tags)
          .where(and(eq(tags.userId, userId), eq(tags.id, tagId)))
          .limit(1);
        if (!tag) return { ok: false as const, reason: "not-found" as const };
        if (await findTag(alias)) return { ok: false as const, reason: "taken" as const };
        const [row] = await db
          .insert(tagAliases)
          .values({ userId, tagId, alias })
          .onConflictDoNothing()
          .returning()
          .catch((error: unknown) => {
            if ((error as { cause?: { code?: string } }).cause?.code === "23505") return [];
            throw error;
          });
        if (!row) return { ok: false as const, reason: "taken" as const };
        return { ok: true as const, alias: { id: row.id, alias: row.alias } };
      },
      async removeAlias(aliasId: string) {
        if (!isUuid(aliasId)) return false;
        const removed = await db
          .delete(tagAliases)
          .where(and(eq(tagAliases.userId, userId), eq(tagAliases.id, aliasId)))
          .returning();
        return removed.length > 0;
      },
      descendants: (tagId: string) => tagClosureIn(db, userId, tagId, "descendants"),
      ancestors: (tagId: string) => tagClosureIn(db, userId, tagId, "ancestors"),
      parentsOf: (tagId: string) => tagNeighbours(db, userId, tagId, "parents"),
      childrenOf: (tagId: string) => tagNeighbours(db, userId, tagId, "children"),
      async addParent(childId: string, parentId: string) {
        if (!isUuid(childId) || !isUuid(parentId)) {
          return { ok: false as const, reason: "not-found" as const };
        }
        if (childId === parentId) return { ok: false as const, reason: "same" as const };
        return (db as unknown as Transactable).transaction(async (tx) => {
          await (tx as unknown as Runner).execute(
            sql`select pg_advisory_xact_lock(hashtext(${"tag-parent:" + userId}))`,
          );
          const found = await tx
            .select({ id: tags.id })
            .from(tags)
            .where(and(eq(tags.userId, userId), inArray(tags.id, [childId, parentId])));
          if (found.length !== 2) return { ok: false as const, reason: "not-found" as const };
          const below = await tagClosureIn(tx, userId, childId, "descendants");
          if (below.some((tag) => tag.id === parentId)) {
            return { ok: false as const, reason: "cycle" as const };
          }
          const [row] = await tx
            .insert(tagParents)
            .values({ userId, childId, parentId })
            .onConflictDoNothing()
            .returning();
          if (!row) return { ok: false as const, reason: "exists" as const };
          return { ok: true as const };
        });
      },
      async removeParent(childId: string, parentId: string) {
        if (!isUuid(childId) || !isUuid(parentId)) return false;
        const removed = await db
          .delete(tagParents)
          .where(
            and(
              eq(tagParents.userId, userId),
              eq(tagParents.childId, childId),
              eq(tagParents.parentId, parentId),
            ),
          )
          .returning();
        return removed.length > 0;
      },
      async listWithCounts() {
        const liveBoardItem = ownedLive(libraryKind);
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
      async count() {
        const [row] = await db.select({ total: count() }).from(tags).where(eq(tags.userId, userId));
        return row?.total ?? 0;
      },
      async hasName(rawName: string) {
        const [row] = await db
          .select({ id: tags.id })
          .from(tags)
          .where(and(eq(tags.userId, userId), sql`lower(${tags.name}) = lower(${rawName.trim()})`))
          .limit(1);
        return row !== undefined;
      },
      async addToItem(itemId: string, rawName: string) {
        const name = rawName.trim();
        if (!name || !(await itemExists(itemId))) return null;
        let tag = await findTag(name);
        if (!tag) {
          await db.insert(tags).values({ name, userId }).onConflictDoNothing();
          tag = await findTag(name);
        }
        if (!tag) return null;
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
      async addToItems(itemIds: string[], rawName: string) {
        let tagged = 0;
        for (const itemId of new Set(itemIds)) {
          if (await this.addToItem(itemId, rawName)) tagged++;
        }
        return tagged;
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
