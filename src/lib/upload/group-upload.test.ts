import { describe, expect, it, vi } from "vite-plus/test";
import { createGroupUploader } from "./group-upload.js";
import type { UploadResponse } from "./upload-queue.svelte.js";

const file = (name: string) => new File(["x"], name, { type: "image/png" });
const progress = () => undefined;

type PostFn = (
  file: File,
  onProgress: (fraction: number) => void,
  fields: Record<string, string>,
) => Promise<UploadResponse>;

describe("createGroupUploader", () => {
  it("posts into an existing group by its id", async () => {
    const post = vi.fn<PostFn>().mockResolvedValue({});
    const upload = createGroupUploader({ targetId: "g1", isGroup: true, post });
    await upload(file("a.png"), progress);
    await upload(file("b.png"), progress);
    expect(post.mock.calls.map(([, , fields]) => fields)).toEqual([
      { groupId: "g1" },
      { groupId: "g1" },
    ]);
  });

  it("turns a single image into a group with the first upload and reuses the new group", async () => {
    const post = vi.fn<PostFn>().mockResolvedValueOnce({ groupId: "new" }).mockResolvedValue({});
    const upload = createGroupUploader({ targetId: "img", isGroup: false, post });
    await upload(file("a.png"), progress);
    await upload(file("b.png"), progress);
    expect(post.mock.calls.map(([, , fields]) => fields)).toEqual([
      { groupId: "img" },
      { groupId: "new" },
    ]);
  });

  it("makes concurrent uploads wait for the group to exist", async () => {
    let resolveFirst!: (value: UploadResponse) => void;
    const post = vi
      .fn<PostFn>()
      .mockReturnValueOnce(new Promise((resolve) => (resolveFirst = resolve)))
      .mockResolvedValue({});
    const upload = createGroupUploader({ targetId: "img", isGroup: false, post });
    const first = upload(file("a.png"), progress);
    const second = upload(file("b.png"), progress);
    expect(post).toHaveBeenCalledTimes(1);
    resolveFirst({ groupId: "new" });
    await Promise.all([first, second]);
    expect(post.mock.calls[1]![2]).toEqual({ groupId: "new" });
  });

  it("lets the next upload create the group when the first fails", async () => {
    const post = vi
      .fn<PostFn>()
      .mockRejectedValueOnce(new Error("nope"))
      .mockResolvedValueOnce({ groupId: "new" });
    const upload = createGroupUploader({ targetId: "img", isGroup: false, post });
    const first = upload(file("a.png"), progress);
    const second = upload(file("b.png"), progress);
    await expect(first).rejects.toThrow("nope");
    await second;
    expect(post.mock.calls.map(([, , fields]) => fields)).toEqual([
      { groupId: "img" },
      { groupId: "img" },
    ]);
  });

  it("fails when the server does not return the new group", async () => {
    const post = vi.fn<PostFn>().mockResolvedValue({});
    const upload = createGroupUploader({ targetId: "img", isGroup: false, post });
    await expect(upload(file("a.png"), progress)).rejects.toThrow("did not return the new group");
  });
});
