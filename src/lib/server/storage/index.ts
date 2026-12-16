import { getWorkerConfig } from "../config";
import { createS3Storage } from "./s3";
import type { ObjectStorage } from "./types";

export { StorageError } from "./errors";
export type { ObjectStorage, StoredObject } from "./types";

let instance: ObjectStorage | undefined;

export function getStorage(): ObjectStorage {
  instance ??= createS3Storage(getWorkerConfig().s3);
  return instance;
}
