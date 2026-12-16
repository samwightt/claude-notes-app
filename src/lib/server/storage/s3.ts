import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { StorageError } from "./errors";
import type { ObjectStorage } from "./types";

export interface S3Config {
  endpoint: string;
  accessKey: string;
  secretKey: string;
  bucket: string;
  region?: string;
}

function isMissing(error: unknown) {
  if (!(error instanceof S3ServiceException) || error.name === "NoSuchBucket") return false;
  return (
    error.name === "NoSuchKey" ||
    error.name === "NotFound" ||
    error.$metadata.httpStatusCode === 404
  );
}

function isBucketRace(error: unknown) {
  return (
    error instanceof S3ServiceException &&
    (error.name === "BucketAlreadyOwnedByYou" || error.name === "BucketAlreadyExists")
  );
}

function isNoBucket(error: unknown) {
  return error instanceof S3ServiceException && error.name === "NoSuchBucket";
}

function toStorageError(error: unknown) {
  if (error instanceof StorageError) return error;
  const detail = error instanceof Error ? error.message : String(error);
  return new StorageError(`Storage request failed: ${detail}`, { cause: error });
}

export function createS3Storage(
  config: S3Config,
): ObjectStorage & { ensureBucket(): Promise<void> } {
  const client = new S3Client({
    endpoint: config.endpoint,
    region: config.region ?? "us-east-1",
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: { accessKeyId: config.accessKey, secretAccessKey: config.secretKey },
  });
  const Bucket = config.bucket;

  let ready: Promise<void> | undefined;
  function ensureBucket() {
    ready ??= (async () => {
      try {
        await client.send(new HeadBucketCommand({ Bucket }));
      } catch (error) {
        if (!isMissing(error)) throw error;
        try {
          await client.send(new CreateBucketCommand({ Bucket }));
        } catch (createError) {
          if (!isBucketRace(createError)) throw createError;
        }
      }
    })().catch((error) => {
      ready = undefined;
      throw toStorageError(error);
    });
    return ready;
  }

  async function run<T>(command: () => Promise<T>) {
    await ensureBucket();
    try {
      return await command();
    } catch (error) {
      if (isNoBucket(error)) ready = undefined;
      throw toStorageError(error);
    }
  }

  return {
    ensureBucket,
    async put(key, body, contentType) {
      await run(() =>
        client.send(
          new PutObjectCommand({ Bucket, Key: key, Body: body, ContentType: contentType }),
        ),
      );
    },
    async get(key) {
      const res = await run(async () => {
        try {
          return await client.send(new GetObjectCommand({ Bucket, Key: key }));
        } catch (error) {
          if (isMissing(error)) return null;
          throw error;
        }
      });
      if (!res?.Body) return null;
      return {
        body: res.Body.transformToWebStream(),
        contentType: res.ContentType,
        size: res.ContentLength,
      };
    },
    async exists(key) {
      return run(async () => {
        try {
          await client.send(new HeadObjectCommand({ Bucket, Key: key }));
          return true;
        } catch (error) {
          if (isMissing(error)) return false;
          throw error;
        }
      });
    },
    async delete(key) {
      await run(() => client.send(new DeleteObjectCommand({ Bucket, Key: key })));
    },
  };
}
