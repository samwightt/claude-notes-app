import { error, json } from "@sveltejs/kit";
import * as v from "valibot";
import { requireUser } from "../../../lib/server/authz";
import { db } from "../../../lib/server/db";
import { library } from "../../../lib/server/library";
import { NOTE_MAX_LENGTH } from "../../../lib/notes/excerpt";
import type { RequestHandler } from "./$types";

const payload = v.object({
  body: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(NOTE_MAX_LENGTH)),
});

export const POST: RequestHandler = async ({ request, locals }) => {
  const user = requireUser(locals.user, "Sign in to create notes.");
  const parsed = v.safeParse(payload, await request.json().catch(() => null));
  if (!parsed.success)
    error(400, `Send JSON like {"body": "text"} up to ${NOTE_MAX_LENGTH} characters.`);
  const note = await library(db, user.id).items.insert({ kind: "note", body: parsed.output.body });
  return json({ id: note.id }, { status: 201 });
};
