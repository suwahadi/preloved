import { closeDatabase } from "../db/client";
import { seedMasterData } from "./seed-master";

if (import.meta.main) {
  await seedMasterData({ includeLocations: true });
  console.log("Master data, settings, dan dokumen legal placeholder sudah di-seed.");
  await closeDatabase();
}
