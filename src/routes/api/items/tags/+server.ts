import { error, json } from "@sveltejs/kit";
import * as v from "valibot";
import { bulkTagSchema } from "#lib/items/bulk-schema.js";
import { requireUser } from "#lib/server/authz.js";
import { db } from "#lib/server/db/index.js";
import { library } from "#lib/server/library/index.js";
import { assertCanUseTag, QuotaError } from "#lib/server/quota.js";
import type { RequestHandler } from "./$types";

export const POST: RequestHandler = async ({ request, locals }) => {
  const user = requireUser(locals.user);
  const body = v.safeParse(bulkTagSchema, await request.json().catch(() => null));
  if (!body.success) error(400, "Send a tag name and up to 200 item ids.");
  try {
    await assertCanUseTag(db, user.id, body.output.name);
  } catch (e) {
    if (e instanceof QuotaError) error(e.status, e.message);
    throw e;
  }
  const tagged = await library(db, user.id).tags.addToItems(body.output.ids, body.output.name);
  return json({ tagged });
};
