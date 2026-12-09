import type { MediaBucket } from "@preloved/shared";
import { S3Client } from "bun";
import { getEnv } from "../../config/env";
import { publicMediaUrl } from "../media/urls";

export type StoredObject = { key: string; size: number; lastModified: Date | null };

export interface ObjectStorage {
  putObject(bucket: MediaBucket, key: string, body: Uint8Array, contentType: string): Promise<void>;
  getObjectStream(bucket: MediaBucket, key: string): Promise<ReadableStream<Uint8Array> | null>;
  deleteObjects(bucket: MediaBucket, keys: string[]): Promise<void>;
  headObject(bucket: MediaBucket, key: string): Promise<{ size: number } | null>;
  listObjects(
    bucket: MediaBucket,
    options: { prefix?: string; continuationToken?: string; maxKeys?: number },
  ): Promise<{ objects: StoredObject[]; nextToken: string | null }>;
  publicUrl(keyPrefix: string, variant: "thumb" | "medium" | "large"): string;
  healthCheck(): Promise<boolean>;
}

export class S3ObjectStorage implements ObjectStorage {
  readonly #clients: Record<MediaBucket, S3Client>;

  constructor() {
    const env = getEnv();
    const base = {
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      virtualHostedStyle: !env.S3_FORCE_PATH_STYLE,
    };
    this.#clients = {
      public: new S3Client({ ...base, bucket: env.S3_BUCKET_PUBLIC }),
      private: new S3Client({ ...base, bucket: env.S3_BUCKET_PRIVATE }),
    };
  }

  async putObject(bucket: MediaBucket, key: string, body: Uint8Array, contentType: string): Promise<void> {
    await this.#clients[bucket].write(key, body, { type: contentType });
  }

  async getObjectStream(bucket: MediaBucket, key: string): Promise<ReadableStream<Uint8Array> | null> {
    const file = this.#clients[bucket].file(key);
    if (!(await file.exists())) return null;
    return file.stream();
  }

  async deleteObjects(bucket: MediaBucket, keys: string[]): Promise<void> {
    for (const key of keys) {
      await this.#clients[bucket].delete(key);
    }
  }

  async headObject(bucket: MediaBucket, key: string): Promise<{ size: number } | null> {
    try {
      const stat = await this.#clients[bucket].stat(key);
      return { size: stat.size };
    } catch {
      return null;
    }
  }

  async listObjects(
    bucket: MediaBucket,
    options: { prefix?: string; continuationToken?: string; maxKeys?: number },
  ): Promise<{ objects: StoredObject[]; nextToken: string | null }> {
    const listOptions: { prefix?: string; continuationToken?: string; maxKeys: number } = {
      maxKeys: options.maxKeys ?? 1000,
    };
    if (options.prefix) listOptions.prefix = options.prefix;
    if (options.continuationToken) listOptions.continuationToken = options.continuationToken;
    const response = await this.#clients[bucket].list(listOptions);
    return {
      objects: (response.contents ?? []).map((item) => ({
        key: item.key,
        size: item.size ?? 0,
        lastModified: item.lastModified ? new Date(item.lastModified) : null,
      })),
      nextToken: response.isTruncated ? (response.nextContinuationToken ?? null) : null,
    };
  }

  publicUrl(keyPrefix: string, variant: "thumb" | "medium" | "large"): string {
    return publicMediaUrl(keyPrefix, variant);
  }

  async healthCheck(): Promise<boolean> {
    await this.#clients.public.list({ maxKeys: 1 });
    await this.#clients.private.list({ maxKeys: 1 });
    return true;
  }
}

export class MemoryObjectStorage implements ObjectStorage {
  readonly buckets: Record<
    MediaBucket,
    Map<string, { body: Uint8Array; contentType: string; createdAt: Date }>
  > = {
    public: new Map(),
    private: new Map(),
  };
  failDeletes = false;

  async putObject(bucket: MediaBucket, key: string, body: Uint8Array, contentType: string): Promise<void> {
    this.buckets[bucket].set(key, { body, contentType, createdAt: new Date() });
  }

  async getObjectStream(bucket: MediaBucket, key: string): Promise<ReadableStream<Uint8Array> | null> {
    const entry = this.buckets[bucket].get(key);
    if (!entry) return null;
    return new Blob([new Uint8Array(entry.body)]).stream();
  }

  async deleteObjects(bucket: MediaBucket, keys: string[]): Promise<void> {
    if (this.failDeletes) throw new Error("Simulated storage delete failure");
    for (const key of keys) this.buckets[bucket].delete(key);
  }

  async headObject(bucket: MediaBucket, key: string): Promise<{ size: number } | null> {
    const entry = this.buckets[bucket].get(key);
    return entry ? { size: entry.body.byteLength } : null;
  }

  async listObjects(
    bucket: MediaBucket,
    options: { prefix?: string },
  ): Promise<{ objects: StoredObject[]; nextToken: string | null }> {
    const objects = [...this.buckets[bucket].entries()]
      .filter(([key]) => !options.prefix || key.startsWith(options.prefix))
      .map(([key, entry]) => ({ key, size: entry.body.byteLength, lastModified: entry.createdAt }));
    return { objects, nextToken: null };
  }

  publicUrl(keyPrefix: string, variant: "thumb" | "medium" | "large"): string {
    return publicMediaUrl(keyPrefix, variant);
  }

  async healthCheck(): Promise<boolean> {
    return true;
  }

  keys(bucket: MediaBucket): string[] {
    return [...this.buckets[bucket].keys()];
  }
}

let storage: ObjectStorage | undefined;

export function getStorage(): ObjectStorage {
  if (!storage) storage = new S3ObjectStorage();
  return storage;
}

export function setStorage(next: ObjectStorage): void {
  storage = next;
}
