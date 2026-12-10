const paymentTypeLabels: Record<string, string> = {
  bank_transfer: "Transfer bank (VA)",
  echannel: "Mandiri Bill",
  permata: "Transfer bank (VA)",
  qris: "QRIS",
  gopay: "GoPay",
  shopeepay: "ShopeePay",
  credit_card: "Kartu kredit",
  cstore: "Gerai retail",
};

const transactionStatusLabels: Record<string, string> = {
  pending: "Menunggu pembayaran",
  capture: "Berhasil",
  settlement: "Berhasil",
  deny: "Ditolak",
  cancel: "Dibatalkan",
  expire: "Kedaluwarsa",
  refund: "Dikembalikan",
  partial_refund: "Dikembalikan sebagian",
  failure: "Gagal",
};

export function paymentTypeLabel(value: string): string {
  return paymentTypeLabels[value] ?? value;
}

export function transactionStatusLabel(value: string): string {
  return transactionStatusLabels[value] ?? value;
}
