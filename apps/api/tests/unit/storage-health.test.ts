import { describe, expect, test } from "bun:test";
import { STORAGE_HEALTH_KEY, writeStorageHealthFile } from "../../src/cli/storage-health";
import { MemoryObjectStorage, setStorage } from "../../src/lib/storage";

describe("storage health file", () => {
  test("writes a small public text file", async () => {
    const storage = new MemoryObjectStorage();
    setStorage(storage);
    await writeStorageHealthFile();
    await writeStorageHealthFile();
    const entry = storage.buckets.public.get(STORAGE_HEALTH_KEY);
    expect(entry?.contentType).toBe("text/plain");
    expect(new TextDecoder().decode(entry?.body)).toBe("ok\n");
    expect(storage.buckets.private.size).toBe(0);
  });
});
