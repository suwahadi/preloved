import type {
  CourierCode,
  DisputeReason,
  DisputeResolution,
  DisputeStatus,
  OfferStatus,
  OrderCancelReason,
  OrderStatus,
  ProductCondition,
  ProductGender,
  ProductStatus,
  ReportReason,
  SellerCancelReason,
  WithdrawalStatus,
} from "./enums";

export const conditionLabels: Record<ProductCondition, string> = {
  new_with_tags: "Baru dengan tag",
  new_without_tags: "Baru tanpa tag",
  very_good: "Sangat baik",
  good: "Baik",
  fair: "Cukup",
};

export const genderLabels: Record<ProductGender, string> = {
  men: "Pria",
  women: "Wanita",
  kids: "Anak",
  unisex: "Unisex",
};

export const productStatusLabels: Record<ProductStatus, string> = {
  draft: "Draf",
  pending_review: "Menunggu review",
  active: "Aktif",
  reserved: "Sedang dalam transaksi",
  sold: "Terjual",
  archived: "Diarsipkan",
  rejected: "Ditolak",
};

export const orderStatusLabels: Record<OrderStatus, string> = {
  pending_payment: "Menunggu pembayaran",
  expired: "Kedaluwarsa",
  late_paid: "Pembayaran terlambat (dikembalikan)",
  paid: "Dibayar",
  cancelled: "Dibatalkan",
  shipped: "Dikirim",
  disputed: "Dalam sengketa",
  completed: "Selesai",
  refunded: "Dikembalikan penuh",
  partially_refunded: "Dikembalikan sebagian",
};

export const offerStatusLabels: Record<OfferStatus, string> = {
  pending: "Menunggu jawaban",
  accepted: "Diterima",
  rejected: "Ditolak",
  countered: "Ditawar balik",
  expired: "Kedaluwarsa",
  used: "Dipakai",
};

export const courierLabels: Record<CourierCode, string> = {
  jne: "JNE",
  jnt: "J&T Express",
  sicepat: "SiCepat",
  anteraja: "AnterAja",
  pos: "Pos Indonesia",
  ninja: "Ninja Xpress",
  idexpress: "ID Express",
  gosend: "GoSend",
  grab_express: "GrabExpress",
  other: "Lainnya",
};

export const sellerCancelReasonLabels: Record<SellerCancelReason, string> = {
  item_damaged: "Barang rusak",
  item_lost: "Barang hilang",
  item_already_sold_elsewhere: "Barang sudah terjual di tempat lain",
  other: "Lainnya",
};

export const orderCancelReasonLabels: Record<OrderCancelReason, string> = {
  ...sellerCancelReasonLabels,
  ship_deadline_exceeded: "Penjual tidak mengirim sebelum batas waktu",
  buyer_cancelled: "Dibatalkan pembeli sebelum bayar",
  payment_failed: "Pembayaran gagal dibuat",
};

export const disputeReasonLabels: Record<DisputeReason, string> = {
  not_as_described: "Tidak sesuai deskripsi",
  undisclosed_defect: "Ada cacat yang tidak disebutkan",
  counterfeit: "Barang palsu",
  wrong_item: "Barang salah",
  not_received: "Barang tidak diterima",
  other: "Lainnya",
};

export const disputeStatusLabels: Record<DisputeStatus, string> = {
  open: "Dibuka",
  awaiting_seller_response: "Menunggu respon penjual",
  under_review: "Ditinjau admin",
  awaiting_return: "Menunggu retur",
  resolved: "Selesai",
  withdrawn: "Ditarik pembeli",
};

export const disputeResolutionLabels: Record<DisputeResolution, string> = {
  release_to_seller: "Dana dirilis ke penjual",
  refund_full: "Refund penuh",
  refund_after_return: "Refund setelah retur",
  refund_partial: "Refund sebagian",
};

export const withdrawalStatusLabels: Record<WithdrawalStatus, string> = {
  requested: "Diajukan",
  processing: "Diproses",
  completed: "Selesai",
  rejected: "Ditolak",
};

export const reportReasonLabels: Record<ReportReason, string> = {
  prohibited_item: "Barang terlarang",
  counterfeit: "Barang palsu",
  scam: "Penipuan",
  harassment: "Pelecehan",
  spam: "Spam",
  other: "Lainnya",
};
