import { error } from "@sveltejs/kit";
import * as v from "valibot";
import { authz, requireUser } from "../../../../lib/server/authz";
import { db } from "../../../../lib/server/db";
import { library } from "../../../../lib/server/library";
import { NOTE_MAX_LENGTH } from "../../../../lib/notes/excerpt";
import { noteBody } from "../../../../lib/notes/schema";
import type { RequestHandler } from "./$types";

const payload = v.object({ body: noteBody });

export const PUT: RequestHandler = async ({ request, locals, params }) => {
  const user = requireUser(locals.user, "Sign in to edit notes.");
  const parsed = v.safeParse(payload, await request.json().catch(() => null));
  if (!parsed.success)
    error(400, `Send JSON like {"body": "text"} up to ${NOTE_MAX_LENGTH} characters.`);
  const owned = library(db, user.id);
  const note = await owned.items.find(params.id);
  if (note?.kind !== "note" || note.deletedAt) error(404, "Note not found");
  if (!(await authz(db).canEdit(user, { type: "item", userId: note.userId })))
    error(404, "Note not found");
  if (!(await owned.items.updateNoteBody(note.id, parsed.output.body)))
    error(404, "Note not found");
  return new Response(null, { status: 204 });
};
