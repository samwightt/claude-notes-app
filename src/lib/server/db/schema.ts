import { bigint, doublePrecision, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const items = pgTable(
  "items",
  {
    id: uuid().primaryKey().defaultRandom(),
    kind: text({ enum: ["note", "image"] }).notNull(),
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
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("items_created_at_idx").on(t.createdAt)],
);

export const tags = pgTable("tags", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull().unique(),
  description: text(),
});

export * from "./auth-schema";
