import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  check,
  doublePrecision,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

export const items = pgTable(
  "items",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: text({ enum: ["note", "image", "set"] }).notNull(),
    title: text(),
    body: text(),
    ocrText: text(),
    ocrAt: timestamp({ withTimezone: true }),
    storageKey: text(),
    capturedAt: timestamp({ withTimezone: true }),
    latitude: doublePrecision(),
    longitude: doublePrecision(),
    cameraMake: text(),
    cameraModel: text(),
    originalName: text(),
    mimeType: text(),
    sizeBytes: bigint({ mode: "number" }),
    fileLastModified: timestamp({ withTimezone: true }),
    thumbnailError: text(),
    groupId: uuid().references((): AnyPgColumn => items.id),
    position: integer(),
    contentSha256: text(),
    perceptualHash: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("items_created_at_idx").on(t.createdAt),
    unique("items_group_position_unique").on(t.groupId, t.position),
    check("items_group_position_paired", sql`(${t.groupId} is null) = (${t.position} is null)`),
    check("items_group_members_are_images", sql`${t.groupId} is null or ${t.kind} = 'image'`),
    index("items_content_sha256_idx").on(t.contentSha256),
    index("items_user_id_created_at_idx").on(t.userId, t.createdAt),
  ],
);

export const tags = pgTable(
  "tags",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text().notNull(),
    description: text(),
  },
  (t) => [unique("tags_user_id_name_unique").on(t.userId, t.name)],
);

export const itemLinks = pgTable(
  "item_links",
  {
    itemA: uuid()
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    itemB: uuid()
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.itemA, t.itemB] }),
    check("item_links_ordered", sql`${t.itemA} < ${t.itemB}`),
    index("item_links_item_b_idx").on(t.itemB),
  ],
);

export const invite = pgTable("invite", {
  id: uuid().primaryKey().defaultRandom(),
  tokenHash: text().notNull().unique(),
  createdBy: text()
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  usedAt: timestamp({ withTimezone: true }),
  usedBy: text().references(() => user.id, { onDelete: "set null" }),
});

export const userSettings = pgTable("user_settings", {
  userId: text()
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  theme: text({ enum: ["device", "light", "dark"] })
    .notNull()
    .default("device"),
});

export const appSetup = pgTable(
  "app_setup",
  {
    id: integer().primaryKey().default(1),
    firstUserId: text().references(() => user.id, { onDelete: "set null" }),
    claimedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [check("app_setup_singleton", sql`${table.id} = 1`)],
);
export * from "./auth-schema";
