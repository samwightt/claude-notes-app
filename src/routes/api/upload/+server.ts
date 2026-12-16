import { error, json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { db } from "../../../lib/server/db";
import { enqueueHash, enqueueOcr, enqueueThumbnail } from "../../../lib/server/jobs/queue";
import { getStorage } from "../../../lib/server/storage";
import { maxUploadBytes, saveImageUpload, UploadError } from "../../../lib/server/uploads";

const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

function declaredLength(request: Request) {
  const header = request.headers.get("content-length");
  if (header === null || !/^\d+$/.test(header.trim())) return null;
  return Number(header);
}

function parseLastModified(value: FormDataEntryValue | null | undefined) {
  if (typeof value !== "string" || value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export const POST: RequestHandler = async ({ request, locals }) => {
  if (!locals.user) error(401, "Sign in to upload.");

  const declared = declaredLength(request);
  if (declared === null)
    error(411, "Send a Content-Length header; chunked uploads are not accepted.");
  if (declared > maxUploadBytes() + MULTIPART_OVERHEAD_BYTES) error(413, "The file is too large.");

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) error(400, 'Send the image as a multipart "file" field.');

  try {
    const { id, exactDuplicates } = await saveImageUpload({
      db,
      userId: locals.user.id,
      storage: getStorage(),
      file,
      lastModified: parseLastModified(form?.get("lastModified")),
    });
    await enqueueThumbnail(id, locals.user.id).catch((e: unknown) => {
      console.error(`Could not enqueue thumbnail for ${id}`, e);
    });
    await enqueueOcr(id, locals.user.id).catch((e: unknown) => {
      console.error(`Could not enqueue OCR for ${id}`, e);
    });
    await enqueueHash(id, locals.user.id).catch((e: unknown) => {
      console.error(`Could not enqueue hashing for ${id}`, e);
    });
    return json({ id, exactDuplicates }, { status: 201 });
  } catch (e: unknown) {
    if (e instanceof UploadError) error(e.status, e.message);
    throw e;
  }
};
