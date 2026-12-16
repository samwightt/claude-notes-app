import type { ObjectStorage, StoredObject } from "./types";

export function createMemoryStorage(): ObjectStorage & { keys(): string[] } {
  const objects = new Map<string, { data: Uint8Array; contentType: string | undefined }>();
  return {
    async put(key, body, contentType) {
      objects.set(key, { data: body.slice(), contentType });
    },
    async get(key) {
      const found = objects.get(key);
      if (!found) return null;
      const data = found.data;
      const result: StoredObject = {
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(data.slice());
            controller.close();
          },
        }),
        contentType: found.contentType,
        size: data.byteLength,
      };
      return result;
    },
    async exists(key) {
      return objects.has(key);
    },
    async delete(key) {
      objects.delete(key);
    },
    keys: () => [...objects.keys()],
  };
}
