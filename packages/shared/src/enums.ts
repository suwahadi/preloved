export const userRoles = ["user", "admin"] as const;
export type UserRole = (typeof userRoles)[number];

export const userStatuses = ["active", "suspended", "deleted"] as const;
export type UserStatus = (typeof userStatuses)[number];

export const userTokenTypes = [
  "email_verification",
  "password_reset",
  "email_change_confirm",
  "email_change_cancel",
] as const;
export type UserTokenType = (typeof userTokenTypes)[number];

export const legalDocumentTypes = ["terms", "privacy", "prohibited_items"] as const;
export type LegalDocumentType = (typeof legalDocumentTypes)[number];

export const sizeGroups = ["clothing", "bottoms", "shoes", "one_size"] as const;
export type SizeGroup = (typeof sizeGroups)[number];

export const brandStatuses = ["active", "pending", "merged"] as const;
export type BrandStatus = (typeof brandStatuses)[number];

export const cityTypes = ["kabupaten", "kota"] as const;
export type CityType = (typeof cityTypes)[number];

export const mediaBuckets = ["public", "private"] as const;
export type MediaBucket = (typeof mediaBuckets)[number];

export const mediaPurposes = [
  "product",
  "avatar",
  "chat",
  "dispute",
  "withdrawal_proof",
  "category",
  "hero",
  "brand",
] as const;
export type MediaPurpose = (typeof mediaPurposes)[number];

export const mediaStatuses = ["active", "pending_delete"] as const;
export type MediaStatus = (typeof mediaStatuses)[number];

export const mediaVariants = ["thumb", "medium", "large"] as const;
export type MediaVariant = (typeof mediaVariants)[number];

export const productGenders = ["men", "women", "kids", "unisex"] as const;
export type ProductGender = (typeof productGenders)[number];

export const productConditions = ["new_with_tags", "new_without_tags", "very_good", "good", "fair"] as const;
export type ProductCondition = (typeof productConditions)[number];

export const productStatuses = [
  "draft",
  "pending_review",
  "active",
  "reserved",
  "sold",
  "archived",
  "rejected",
] as const;
export type ProductStatus = (typeof productStatuses)[number];

export const publicProductStatuses = ["active", "reserved"] as const;

export const searchSorts = ["relevance", "newest", "price_asc", "price_desc", "popular"] as const;
export type SearchSort = (typeof searchSorts)[number];

export const messageTypes = ["text", "image", "offer", "system"] as const;
export type MessageType = (typeof messageTypes)[number];

export const offerStatuses = ["pending", "accepted", "rejected", "countered", "expired", "used"] as const;
export type OfferStatus = (typeof offerStatuses)[number];

export const offerActions = ["accept", "reject", "counter"] as const;
export type OfferAction = (typeof offerActions)[number];

export const orderStatuses = [
  "pending_payment",
  "expired",
  "late_paid",
  "paid",
  "cancelled",
  "shipped",
  "disputed",
  "completed",
  "refunded",
  "partially_refunded",
] as const;
export type OrderStatus = (typeof orderStatuses)[number];

export const orderStatusGroups = ["in_progress", "completed", "cancelled"] as const;
export type OrderStatusGroup = (typeof orderStatusGroups)[number];

export const orderStatusGroupMembers: Record<OrderStatusGroup, readonly OrderStatus[]> = {
  in_progress: ["pending_payment", "paid", "shipped", "disputed", "late_paid"],
  completed: ["completed"],
  cancelled: ["cancelled", "expired", "refunded", "partially_refunded"],
};

export const orderActorTypes = ["buyer", "seller", "admin", "system"] as const;
export type OrderActorType = (typeof orderActorTypes)[number];

export const courierCodes = [
  "jne",
  "jnt",
  "sicepat",
  "anteraja",
  "pos",
  "ninja",
  "idexpress",
  "gosend",
  "grab_express",
  "other",
] as const;
export type CourierCode = (typeof courierCodes)[number];

export const sellerCancelReasons = [
  "item_damaged",
  "item_lost",
  "item_already_sold_elsewhere",
  "other",
] as const;
export type SellerCancelReason = (typeof sellerCancelReasons)[number];

export const systemCancelReasons = ["ship_deadline_exceeded", "buyer_cancelled", "payment_failed"] as const;
export type SystemCancelReason = (typeof systemCancelReasons)[number];
export type OrderCancelReason = SellerCancelReason | SystemCancelReason;

export const walletBuckets = ["pending", "available", "locked"] as const;
export type WalletBucket = (typeof walletBuckets)[number];

export const ledgerDirections = ["credit", "debit"] as const;
export type LedgerDirection = (typeof ledgerDirections)[number];

export const ledgerEntryTypes = [
  "escrow_hold",
  "escrow_release",
  "platform_fee",
  "order_refund",
  "partial_refund",
  "late_payment_refund",
  "withdrawal_lock",
  "withdrawal_paid",
  "withdrawal_refund",
  "adjustment",
] as const;
export type LedgerEntryType = (typeof ledgerEntryTypes)[number];

export const ledgerReferenceTypes = ["order", "withdrawal", "dispute", "adjustment"] as const;
export type LedgerReferenceType = (typeof ledgerReferenceTypes)[number];

export const withdrawalStatuses = ["requested", "processing", "completed", "rejected"] as const;
export type WithdrawalStatus = (typeof withdrawalStatuses)[number];

export const reconciliationStatuses = ["ok", "mismatch", "error"] as const;
export type ReconciliationStatus = (typeof reconciliationStatuses)[number];

export const disputeReasons = [
  "not_as_described",
  "undisclosed_defect",
  "counterfeit",
  "wrong_item",
  "not_received",
  "other",
] as const;
export type DisputeReason = (typeof disputeReasons)[number];

export const disputeStatuses = [
  "open",
  "awaiting_seller_response",
  "under_review",
  "awaiting_return",
  "resolved",
  "withdrawn",
] as const;
export type DisputeStatus = (typeof disputeStatuses)[number];

export const disputeResolutions = [
  "release_to_seller",
  "refund_full",
  "refund_after_return",
  "refund_partial",
] as const;
export type DisputeResolution = (typeof disputeResolutions)[number];

export const disputeSenderRoles = ["buyer", "seller", "admin"] as const;
export type DisputeSenderRole = (typeof disputeSenderRoles)[number];

export const reviewStatuses = ["visible", "hidden"] as const;
export type ReviewStatus = (typeof reviewStatuses)[number];

export const reportTargetTypes = ["product", "user", "message", "review"] as const;
export type ReportTargetType = (typeof reportTargetTypes)[number];

export const reportReasons = [
  "prohibited_item",
  "counterfeit",
  "scam",
  "harassment",
  "spam",
  "other",
] as const;
export type ReportReason = (typeof reportReasons)[number];

export const reportStatuses = ["open", "actioned", "dismissed"] as const;
export type ReportStatus = (typeof reportStatuses)[number];

export const emailStatuses = ["queued", "sent", "failed"] as const;
export type EmailStatus = (typeof emailStatuses)[number];

export const sseEventTypes = [
  "message.created",
  "message.read",
  "offer.updated",
  "notification.created",
  "order.updated",
  "conversation.updated",
] as const;
export type SseEventType = (typeof sseEventTypes)[number];

export const exportTypes = ["orders", "ledger", "withdrawals"] as const;
export type ExportType = (typeof exportTypes)[number];

export const sitemapTypes = ["products", "categories", "brands", "sellers"] as const;
export type SitemapType = (typeof sitemapTypes)[number];
