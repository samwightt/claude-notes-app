import { error } from "@sveltejs/kit";
import { requireUser } from "../../../../lib/server/authz";
import { db } from "../../../../lib/server/db";
import { library } from "../../../../lib/server/library";
import { NOTE_PAYLOAD_HINT, parseNotePayload } from "#lib/notes/schema.js";
import type { RequestHandler } from "./$types";

export const PUT: RequestHandler = async ({ request, locals, params }) => {
  const user = requireUser(locals.user, "Sign in to edit notes.");
  const body = parseNotePayload(await request.json().catch(() => null));
  if (body === null) error(400, NOTE_PAYLOAD_HINT);
  const owned = library(db, user.id);
  const note = await owned.items.find(params.id);
  if (note?.kind !== "note" || note.deletedAt) error(404, "Note not found");
  if (!(await owned.items.updateNoteBody(note.id, body))) error(404, "Note not found");
  return new Response(null, { status: 204 });
};
