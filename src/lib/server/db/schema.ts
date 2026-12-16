import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  check,
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

export const items = pgTable(
  "items",
  {
    id: uuid().primaryKey().defaultRandom(),
    kind: text({ enum: ["note", "image", "set"] }).notNull(),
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
    groupId: uuid().references((): AnyPgColumn => items.id),
    position: integer(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("items_created_at_idx").on(t.createdAt),
    index("items_group_id_idx").on(t.groupId),
    unique("items_group_position_unique").on(t.groupId, t.position),
    check("items_group_position_paired", sql`(${t.groupId} is null) = (${t.position} is null)`),
    check("items_group_members_are_images", sql`${t.groupId} is null or ${t.kind} = 'image'`),
  ],
);

export const tags = pgTable("tags", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull().unique(),
  description: text(),
});

export * from "./auth-schema";
