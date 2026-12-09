import { closeDatabase } from "../db/client";
import { reencryptBankData } from "../modules/bank-accounts/reencrypt";

if (import.meta.main) {
  const result = await reencryptBankData();
  console.log(
    `Enkripsi ulang selesai dengan kunci versi ${result.activeVersion}: ${result.accounts} rekening, ${result.withdrawals} snapshot withdrawal.`,
  );
  await closeDatabase();
  process.exit(0);
}
