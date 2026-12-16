CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE INDEX "items_search_vector_idx" ON "items" USING gin (to_tsvector('simple', (coalesce("title", '') || ' ' || coalesce("body", ''))));--> statement-breakpoint
CREATE INDEX "items_search_trgm_idx" ON "items" USING gin ((coalesce("title", '') || ' ' || coalesce("body", '')) gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "tags_name_trgm_idx" ON "tags" USING gin ("name" gin_trgm_ops);