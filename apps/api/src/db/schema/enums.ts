import {
  brandStatuses,
  cityTypes,
  disputeReasons,
  disputeResolutions,
  disputeSenderRoles,
  disputeStatuses,
  emailStatuses,
  ledgerDirections,
  ledgerEntryTypes,
  legalDocumentTypes,
  mediaBuckets,
  mediaPurposes,
  mediaStatuses,
  messageTypes,
  offerStatuses,
  orderActorTypes,
  orderStatuses,
  productConditions,
  productGenders,
  productStatuses,
  reconciliationStatuses,
  reportReasons,
  reportStatuses,
  reportTargetTypes,
  reviewStatuses,
  sizeGroups,
  userRoles,
  userStatuses,
  userTokenTypes,
  walletBuckets,
  withdrawalStatuses,
} from "@preloved/shared";
import { pgEnum } from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", userRoles);
export const userStatusEnum = pgEnum("user_status", userStatuses);
export const userTokenTypeEnum = pgEnum("user_token_type", userTokenTypes);
export const legalDocumentTypeEnum = pgEnum("legal_document_type", legalDocumentTypes);
export const sizeGroupEnum = pgEnum("size_group", sizeGroups);
export const brandStatusEnum = pgEnum("brand_status", brandStatuses);
export const cityTypeEnum = pgEnum("city_type", cityTypes);
export const mediaBucketEnum = pgEnum("media_bucket", mediaBuckets);
export const mediaPurposeEnum = pgEnum("media_purpose", mediaPurposes);
export const mediaStatusEnum = pgEnum("media_status", mediaStatuses);
export const productGenderEnum = pgEnum("product_gender", productGenders);
export const productConditionEnum = pgEnum("product_condition", productConditions);
export const productStatusEnum = pgEnum("product_status", productStatuses);
export const messageTypeEnum = pgEnum("message_type", messageTypes);
export const offerStatusEnum = pgEnum("offer_status", offerStatuses);
export const orderStatusEnum = pgEnum("order_status", orderStatuses);
export const orderActorTypeEnum = pgEnum("order_actor_type", orderActorTypes);
export const walletBucketEnum = pgEnum("wallet_bucket", walletBuckets);
export const ledgerDirectionEnum = pgEnum("ledger_direction", ledgerDirections);
export const ledgerEntryTypeEnum = pgEnum("ledger_entry_type", ledgerEntryTypes);
export const withdrawalStatusEnum = pgEnum("withdrawal_status", withdrawalStatuses);
export const reconciliationStatusEnum = pgEnum("reconciliation_status", reconciliationStatuses);
export const disputeReasonEnum = pgEnum("dispute_reason", disputeReasons);
export const disputeStatusEnum = pgEnum("dispute_status", disputeStatuses);
export const disputeResolutionEnum = pgEnum("dispute_resolution", disputeResolutions);
export const disputeSenderRoleEnum = pgEnum("dispute_sender_role", disputeSenderRoles);
export const reviewStatusEnum = pgEnum("review_status", reviewStatuses);
export const reportTargetTypeEnum = pgEnum("report_target_type", reportTargetTypes);
export const reportReasonEnum = pgEnum("report_reason", reportReasons);
export const reportStatusEnum = pgEnum("report_status", reportStatuses);
export const emailStatusEnum = pgEnum("email_status", emailStatuses);
