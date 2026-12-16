import { error } from "@sveltejs/kit";
import * as v from "valibot";
import { requireUser } from "../../../../lib/server/authz";
import { db } from "../../../../lib/server/db";
import { library } from "../../../../lib/server/library";
import { IMAGE_DESCRIPTION_MAX, IMAGE_TITLE_MAX } from "../../../../lib/detail/image-text";
import type { RequestHandler } from "./$types";

const payload = v.object({
  title: v.pipe(v.string(), v.maxLength(IMAGE_TITLE_MAX)),
  description: v.pipe(v.string(), v.maxLength(IMAGE_DESCRIPTION_MAX)),
});

const blankToNull = (text: string) => text.trim() || null;

export const PUT: RequestHandler = async ({ request, locals, params }) => {
  const user = requireUser(locals.user, "Sign in to edit images.");
  const parsed = v.safeParse(payload, await request.json().catch(() => null));
  if (!parsed.success) {
    error(
      400,
      `Send JSON like {"title": "", "description": ""} with a title up to ${IMAGE_TITLE_MAX} and a description up to ${IMAGE_DESCRIPTION_MAX} characters.`,
    );
  }
  const saved = await library(db, user.id).items.updateImageText(params.id, {
    title: blankToNull(parsed.output.title),
    body: blankToNull(parsed.output.description),
  });
  if (!saved) error(404, "Image not found");
  return new Response(null, { status: 204 });
};
