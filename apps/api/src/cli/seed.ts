import { closeDatabase } from "../db/client";
import { seedDemoData } from "./seed-demo";
import { seedMasterData } from "./seed-master";

if (import.meta.main) {
  await seedMasterData({ includeLocations: true });
  console.log("Master data, settings, dan dokumen legal placeholder sudah di-seed.");
  if (Bun.argv.includes("--master-only")) {
    console.log("Opsi --master-only aktif. Data demo tidak dibuat.");
  } else {
    await seedDemoData();
  }
  await closeDatabase();
}
