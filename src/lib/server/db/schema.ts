import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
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
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { itemEventKinds } from "../../item-events";
import { user } from "./auth-schema";

export const itemKinds = ["note", "image", "set", "link"] as const;
export type ItemKind = (typeof itemKinds)[number];
export const itemKind = pgEnum("item_kind", itemKinds);

export const linkFetchStatuses = ["pending", "ready", "failed"] as const;
export type LinkFetchStatus = (typeof linkFetchStatuses)[number];
export const linkFetchStatus = pgEnum("link_fetch_status", linkFetchStatuses);

export const itemSearchText = sql`(coalesce("title", '') || ' ' || coalesce("body", ''))`;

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
    displaySizeBytes: bigint({ mode: "number" }),
    thumbnailSizeBytes: bigint({ mode: "number" }),
    fileLastModified: timestamp({ withTimezone: true }),
    width: integer(),
    height: integer(),
    thumbnailError: text(),
    thumbnailErrorAt: timestamp({ withTimezone: true }),
    thumbnailRepairs: integer().notNull().default(0),
    ocrError: text(),
    ocrErrorAt: timestamp({ withTimezone: true }),
    ocrRepairs: integer().notNull().default(0),
    groupId: uuid().references((): AnyPgColumn => items.id),
    position: integer(),
    contentSha256: text(),
    perceptualHash: text(),
    url: text(),
    normalizedUrl: text(),
    siteName: text(),
    faviconKey: text(),
    imageKey: text(),
    fetchStatus: linkFetchStatus(),
    fetchError: text(),
    fetchedAt: timestamp({ withTimezone: true }),
    importSource: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    index("items_created_at_idx").on(t.createdAt),
    index("items_user_id_updated_at_idx").on(t.userId, t.updatedAt),
    index("items_user_id_captured_at_idx").on(t.userId, t.capturedAt),
    unique("items_group_position_unique").on(t.groupId, t.position),
    check("items_group_position_paired", sql`(${t.groupId} is null) = (${t.position} is null)`),
    check("items_group_members_are_images", sql`${t.groupId} is null or ${t.kind} = 'image'`),
    check(
      "items_image_has_file",
      sql`${t.kind} <> 'image' or (${t.storageKey} is not null and ${t.mimeType} is not null)`,
    ),
    check(
      "items_link_has_url",
      sql`${t.kind}::text <> 'link' or (coalesce(${t.url} ~* '^https?://[^[:space:]]+$', false) and coalesce(${t.normalizedUrl} ~* '^https?://[^[:space:]]+$', false) and ${t.fetchStatus} is not null)`,
    ),
    check(
      "items_link_columns_only_on_links",
      sql`${t.kind}::text = 'link' or (${t.url} is null and ${t.normalizedUrl} is null and ${t.siteName} is null and ${t.faviconKey} is null and ${t.imageKey} is null and ${t.fetchStatus} is null and ${t.fetchError} is null and ${t.fetchedAt} is null)`,
    ),
    index("items_user_id_normalized_url_idx").on(t.userId, t.normalizedUrl),
    index("items_content_sha256_idx").on(t.contentSha256),
    index("items_user_id_created_at_idx").on(t.userId, t.createdAt),
    index("items_search_vector_idx").using("gin", sql`to_tsvector('simple', ${itemSearchText})`),
    index("items_search_trgm_idx").using("gin", sql`${itemSearchText} gin_trgm_ops`),
    unique("items_user_import_source_unique").on(t.userId, t.importSource),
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
  (t) => [
    index("tags_name_trgm_idx").using("gin", sql`${t.name} gin_trgm_ops`),
    unique("tags_user_id_name_unique").on(t.userId, t.name),
    uniqueIndex("tags_user_id_lower_name_unique").on(t.userId, sql`lower(${t.name})`),
  ],
);

export const tagAliases = pgTable(
  "tag_alias",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    tagId: uuid()
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
    alias: text().notNull(),
  },
  (t) => [
    uniqueIndex("tag_alias_user_id_lower_alias_unique").on(t.userId, sql`lower(${t.alias})`),
    index("tag_alias_tag_id_idx").on(t.tagId),
  ],
);

export const tagParents = pgTable(
  "tag_parent",
  {
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    childId: uuid()
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
    parentId: uuid()
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.childId, t.parentId] }),
    check("tag_parent_distinct", sql`${t.childId} <> ${t.parentId}`),
    index("tag_parent_parent_id_idx").on(t.parentId),
    index("tag_parent_user_id_idx").on(t.userId),
  ],
);

export const itemTags = pgTable(
  "item_tags",
  {
    itemId: uuid()
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    tagId: uuid()
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.itemId, t.tagId] }), index("item_tags_tag_id_idx").on(t.tagId)],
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
  revokedAt: timestamp({ withTimezone: true }),
});

export const deviceLinks = pgTable(
  "device_links",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    tokenHash: text().notNull().unique(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    usedAt: timestamp({ withTimezone: true }),
    revokedAt: timestamp({ withTimezone: true }),
  },
  (t) => [index("device_links_user_id_idx").on(t.userId)],
);

export const userSettings = pgTable("user_settings", {
  userId: text()
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  theme: text({ enum: ["device", "light", "dark"] })
    .notNull()
    .default("device"),
  boardView: text({ enum: ["grid", "table"] })
    .notNull()
    .default("grid"),
  density: text({ enum: ["compact", "comfortable", "large"] })
    .notNull()
    .default("comfortable"),
});

export const shortcutOverrides = pgTable(
  "shortcut_overrides",
  {
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    actionId: text().notNull(),
    keys: text().array().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.actionId] })],
);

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

export const signInEvent = pgTable(
  "sign_in_event",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    method: text({ enum: ["passkey", "password", "link"] }).notNull(),
    success: boolean().notNull(),
    device: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sign_in_event_user_created_idx").on(t.userId, t.createdAt)],
);

export const itemEvents = pgTable(
  "item_events",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    itemId: uuid()
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    kind: text({ enum: itemEventKinds }).notNull(),
    source: text().notNull(),
    message: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("item_events_item_id_created_at_idx").on(t.itemId, t.createdAt)],
);

export * from "./auth-schema";

export const sweepRuns = pgTable("sweep_runs", {
  task: text().primaryKey(),
  ranAt: timestamp({ withTimezone: true }).notNull(),
  durationMs: integer().notNull(),
  ok: boolean().notNull(),
  summary: text(),
  error: text(),
});
