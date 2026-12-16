import { xhrPost, type UploadResponse, type Uploader } from "./upload-queue.svelte.js";

type Post = (
  file: File,
  onProgress: (fraction: number) => void,
  fields: Record<string, string>,
) => Promise<UploadResponse>;

const defaultPost: Post = (file, onProgress, fields) =>
  xhrPost("/api/upload", file, onProgress, fields);

const noop = () => undefined;

export function createGroupUploader({
  targetId,
  isGroup,
  post = defaultPost,
}: {
  targetId: string;
  isGroup: boolean;
  post?: Post;
}): Uploader {
  let target = targetId;
  let grouped = isGroup;
  let creating: Promise<void> | null = null;

  async function upload(file: File, onProgress: (fraction: number) => void): Promise<void> {
    if (grouped) {
      await post(file, onProgress, { groupId: target });
      return;
    }
    if (creating) {
      await creating;
      return upload(file, onProgress);
    }
    const first = post(file, onProgress, { groupId: target }).then(({ groupId }) => {
      if (!groupId) throw new Error("The server did not return the new group");
      target = groupId;
      grouped = true;
    });
    creating = first.then(noop, noop).finally(() => {
      creating = null;
    });
    await first;
  }

  return upload;
}
