import { getStorage } from "../lib/storage";

export const STORAGE_HEALTH_KEY = "health.txt";

export async function writeStorageHealthFile(): Promise<void> {
  await getStorage().putObject("public", STORAGE_HEALTH_KEY, new TextEncoder().encode("ok\n"), "text/plain");
}

if (import.meta.main) {
  await writeStorageHealthFile();
  console.log(`File ${STORAGE_HEALTH_KEY} ditulis ke bucket publik.`);
  process.exit(0);
}
