import { error, json } from "@sveltejs/kit";
import * as v from "valibot";
import { requireUser } from "../../../lib/server/authz";
import { db } from "../../../lib/server/db";
import { onQuotaError } from "#lib/server/quota.js";
import { createLink } from "../../../lib/server/link-items";
import { addLinkSchema } from "../../../lib/link-url";
import type { RequestHandler } from "./$types";

export const POST: RequestHandler = async ({ request, locals }) => {
  const user = requireUser(locals.user, "Sign in to save links.");
  const parsed = v.safeParse(addLinkSchema, await request.json().catch(() => null));
  if (!parsed.success) error(400, parsed.issues[0].message);
  const { id, queued } = await onQuotaError(
    () => createLink(db, user.id, parsed.output.url),
    (e) => error(e.status, e.message),
  );
  return json({ id, queued }, { status: 201 });
};
