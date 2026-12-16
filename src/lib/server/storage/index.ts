import { createMemoryStorage } from "./memory";
import { createS3Storage } from "./s3";
import type { ObjectStorage } from "./types";

export type { ObjectStorage, StoredObject } from "./types";

let instance: ObjectStorage | undefined;

function required(name: "S3_ENDPOINT" | "S3_ACCESS_KEY" | "S3_SECRET_KEY" | "S3_BUCKET") {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

export function getStorage(): ObjectStorage {
  if (!instance && process.env.STORAGE === "memory") instance = createMemoryStorage();
  instance ??= createS3Storage({
    endpoint: required("S3_ENDPOINT"),
    accessKey: required("S3_ACCESS_KEY"),
    secretKey: required("S3_SECRET_KEY"),
    bucket: required("S3_BUCKET"),
  });
  return instance;
}

export function setStorage(storage: ObjectStorage) {
  instance = storage;
}
