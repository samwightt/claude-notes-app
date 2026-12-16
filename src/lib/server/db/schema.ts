import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  check,
  doublePrecision,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

export const itemKinds = ["note", "image", "set"] as const;
export type ItemKind = (typeof itemKinds)[number];
export const itemKind = pgEnum("item_kind", itemKinds);

export const items = pgTable(
  "items",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: itemKind().notNull(),
    title: text(),
    body: text(),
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
    check(
      "items_image_has_file",
      sql`${t.kind} <> 'image' or (${t.storageKey} is not null and ${t.mimeType} is not null)`,
    ),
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
export const passwordThrottle = pgTable("password_throttle", {
  key: text().primaryKey(),
  attempts: integer().notNull().default(0),
  windowStart: bigint({ mode: "number" }).notNull(),
  lockedUntil: bigint({ mode: "number" }).notNull().default(0),
  strikes: integer().notNull().default(0),
});

export * from "./auth-schema";
