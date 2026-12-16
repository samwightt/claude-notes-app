import { error, json } from "@sveltejs/kit";
import { requireUser } from "#lib/server/authz.js";
import { db } from "#lib/server/db/index.js";
import { library } from "#lib/server/library/index.js";
import { NOTE_PAYLOAD_HINT, parseNotePayload } from "#lib/notes/schema.js";
import { assertWithinQuota, QuotaError } from "#lib/server/quota.js";
import type { RequestHandler } from "./$types";

export const POST: RequestHandler = async ({ request, locals }) => {
  const user = requireUser(locals.user, "Sign in to create notes.");
  const body = parseNotePayload(await request.json().catch(() => null));
  if (body === null) error(400, NOTE_PAYLOAD_HINT);
  try {
    await assertWithinQuota(db, user.id);
  } catch (e) {
    if (e instanceof QuotaError) error(e.status, e.message);
    throw e;
  }
  const note = await library(db, user.id).items.insert({ kind: "note", body });
  return json({ id: note.id }, { status: 201 });
};
