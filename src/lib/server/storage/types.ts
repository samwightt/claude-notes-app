export interface StoredObject {
  body: ReadableStream<Uint8Array>;
  contentType: string | undefined;
  size: number | undefined;
}

export interface ObjectStorage {
  put(key: string, body: Uint8Array, contentType?: string): Promise<void>;
  get(key: string): Promise<StoredObject | null>;
  exists(key: string): Promise<boolean>;
  delete(key: string): Promise<void>;
}
