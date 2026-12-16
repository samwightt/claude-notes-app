import { error, json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { db } from "../../../lib/server/db";
import { getStorage } from "../../../lib/server/storage";
import { maxUploadBytes, saveImageUpload, UploadError } from "../../../lib/server/uploads";

export const POST: RequestHandler = async ({ request, locals }) => {
  if (!locals.user) error(401, "Sign in to upload.");

  const declared = Number(request.headers.get("content-length"));
  if (declared > maxUploadBytes() + 64 * 1024) error(413, "The file is too large.");

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) error(400, 'Send the image as a multipart "file" field.');

  const lastModified = Number(form?.get("lastModified"));
  try {
    const id = await saveImageUpload({
      db,
      storage: getStorage(),
      file,
      lastModified: Number.isFinite(lastModified) ? lastModified : null,
    });
    return json({ id }, { status: 201 });
  } catch (e: unknown) {
    if (e instanceof UploadError) error(e.status, e.message);
    throw e;
  }
};
