import { createS3Storage } from "./s3";
import type { ObjectStorage } from "./types";

export type { ObjectStorage, StoredObject } from "./types";

let instance: ObjectStorage | undefined;

export function getStorage(): ObjectStorage {
  instance ??= createS3Storage({
    endpoint: process.env.S3_ENDPOINT ?? "http://localhost:9000",
    accessKey: process.env.S3_ACCESS_KEY ?? "rustfsadmin",
    secretKey: process.env.S3_SECRET_KEY ?? "rustfsadmin",
    bucket: process.env.S3_BUCKET ?? "magpie",
  });
  return instance;
}

export function setStorage(storage: ObjectStorage) {
  instance = storage;
}
