import { error, json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { requireUser } from "../../../lib/server/authz";
import { db } from "../../../lib/server/db";
import { enqueueHash, enqueueOcr, enqueueThumbnail } from "../../../lib/server/jobs/queue";
import { getStorage } from "../../../lib/server/storage";
import { asId } from "../../../lib/server/groups-http";
import { GroupError } from "../../../lib/server/groups";
import {
  maxUploadBytes,
  saveImageUpload,
  saveImageUploadIntoGroup,
  UploadError,
} from "../../../lib/server/uploads";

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
  const user = requireUser(locals.user, "Sign in to upload.");

  const declared = declaredLength(request);
  if (declared === null)
    error(411, "Send a Content-Length header; chunked uploads are not accepted.");
  if (declared > maxUploadBytes() + MULTIPART_OVERHEAD_BYTES) error(413, "The file is too large.");

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) error(400, 'Send the image as a multipart "file" field.');

  try {
    const common = {
      userId: user.id,
      storage: getStorage(),
      file,
      lastModified: parseLastModified(form?.get("lastModified")),
    };
    const groupId = form?.get("groupId");
    const afterItemId = form?.get("afterItemId");
    if (groupId !== null && groupId !== undefined) asId(groupId, "groupId");
    if (afterItemId !== null && afterItemId !== undefined) {
      asId(afterItemId, "afterItemId");
      if (!groupId) error(400, "afterItemId needs groupId.");
    }
    let id: string;
    let exactDuplicates: Awaited<ReturnType<typeof saveImageUpload>>["exactDuplicates"];
    let resultGroupId: string | undefined;
    if (typeof groupId === "string" && groupId) {
      ({
        id,
        exactDuplicates,
        groupId: resultGroupId,
      } = await saveImageUploadIntoGroup({
        ...common,
        db,
        targetId: groupId,
        afterItemId: typeof afterItemId === "string" ? afterItemId : null,
      }));
    } else {
      ({ id, exactDuplicates } = await saveImageUpload({ ...common, db }));
    }
    await enqueueThumbnail(id, user.id).catch((e: unknown) => {
      console.error(`Could not enqueue thumbnail for ${id}`, e);
    });
    await enqueueOcr(id, user.id).catch((e: unknown) => {
      console.error(`Could not enqueue OCR for ${id}`, e);
    });
    await enqueueHash(id, user.id).catch((e: unknown) => {
      console.error(`Could not enqueue hashing for ${id}`, e);
    });
    return json(
      resultGroupId ? { id, exactDuplicates, groupId: resultGroupId } : { id, exactDuplicates },
      { status: 201 },
    );
  } catch (e: unknown) {
    if (e instanceof UploadError) error(e.status, e.message);
    if (e instanceof GroupError) error(e.status, e.message);
    throw e;
  }
};
