import { and, asc, count, desc, eq, sql, type SQL } from "drizzle-orm";
import * as v from "valibot";
import type { Database } from "../db/types";
import { DEFAULT_THEME, type Theme } from "../../theme";
import { items, tags, userSettings } from "../db/schema";

type NewItem = Omit<typeof items.$inferInsert, "userId">;
type NewTag = Omit<typeof tags.$inferInsert, "userId">;

const uuid = v.pipe(v.string(), v.uuid());

export function library(db: Database, userId: string) {
  if (!userId) throw new Error("A library needs a user id");
  return {
    userId,
    items: {
      owned: (extra?: SQL) => and(eq(items.userId, userId), extra),
      async find(id: string) {
        if (!v.is(uuid, id)) return null;
        const [row] = await db
          .select()
          .from(items)
          .where(and(eq(items.userId, userId), eq(items.id, id)))
          .limit(1);
        return row ?? null;
      },
      list: () =>
        db.select().from(items).where(eq(items.userId, userId)).orderBy(desc(items.createdAt)),
      listLinks: () =>
        db
          .select()
          .from(items)
          .where(and(eq(items.userId, userId), eq(items.kind, "link")))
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
      async countImages() {
        const [row] = await db
          .select({ total: count() })
          .from(items)
          .where(and(eq(items.userId, userId), eq(items.kind, "image")));
        return row.total;
      },
      listImages: ({ limit, offset }: { limit: number; offset: number }) =>
        db
          .select()
          .from(items)
          .where(and(eq(items.userId, userId), eq(items.kind, "image")))
          .orderBy(desc(items.createdAt), desc(items.id))
          .limit(limit)
          .offset(offset),
      async imageNeighbours(id: string) {
        const imageOrder = sql`(${items.createdAt}, ${items.id})`;
        const anchor = sql`(select "createdAt", "id" from "items" where "id" = ${id} and "userId" = ${userId})`;
        const images = and(eq(items.userId, userId), eq(items.kind, "image"));
        const [newer] = await db
          .select({ id: items.id })
          .from(items)
          .where(and(images, sql`${imageOrder} > ${anchor}`))
          .orderBy(asc(items.createdAt), asc(items.id))
          .limit(1);
        const [older] = await db
          .select({ id: items.id })
          .from(items)
          .where(and(images, sql`${imageOrder} < ${anchor}`))
          .orderBy(desc(items.createdAt), desc(items.id))
          .limit(1);
        const [ahead] = await db
          .select({ total: count() })
          .from(items)
          .where(and(images, sql`${imageOrder} > ${anchor}`));
        return { newerId: newer?.id ?? null, olderId: older?.id ?? null, index: ahead.total };
      },
      async insert(values: NewItem) {
        const [row] = await db
          .insert(items)
          .values({ ...values, userId })
          .returning();
        return row;
      },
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
    },
  };
}

export type Library = ReturnType<typeof library>;
