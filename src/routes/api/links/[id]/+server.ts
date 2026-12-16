import { error } from "@sveltejs/kit";
import * as v from "valibot";
import { requireUser } from "../../../../lib/server/authz";
import { db } from "../../../../lib/server/db";
import { library } from "../../../../lib/server/library";
import { LINK_DESCRIPTION_MAX, LINK_TITLE_MAX } from "../../../../lib/links/text";
import type { RequestHandler } from "./$types";

const payload = v.object({
  title: v.pipe(v.string(), v.maxLength(LINK_TITLE_MAX)),
  description: v.pipe(v.string(), v.maxLength(LINK_DESCRIPTION_MAX)),
});

const blankToNull = (text: string) => text.trim() || null;

export const PATCH: RequestHandler = async ({ request, locals, params }) => {
  const user = requireUser(locals.user, "Sign in to edit links.");
  const parsed = v.safeParse(payload, await request.json().catch(() => null));
  if (!parsed.success) {
    error(
      400,
      `Send JSON like {"title": "", "description": ""} with a title up to ${LINK_TITLE_MAX} and a description up to ${LINK_DESCRIPTION_MAX} characters.`,
    );
  }
  const saved = await library(db, user.id).items.updateLinkText(params.id, {
    title: blankToNull(parsed.output.title),
    body: blankToNull(parsed.output.description),
  });
  if (!saved) error(404, "Link not found");
  return new Response(null, { status: 204 });
};
