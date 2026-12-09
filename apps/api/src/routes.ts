import { createRouter } from "./lib/openapi";
import { addressRoutes } from "./modules/addresses/routes";
import { adminRoutes } from "./modules/admin/routes";
import { authRoutes } from "./modules/auth/routes";
import { bankAccountRoutes } from "./modules/bank-accounts/routes";
import { blockRoutes } from "./modules/blocks/routes";
import { catalogRoutes } from "./modules/catalog/routes";
import { chatRoutes } from "./modules/chat/routes";
import { disputeRoutes } from "./modules/disputes/routes";
import { eventRoutes } from "./modules/events/routes";
import { healthRoutes } from "./modules/health/routes";
import { legalRoutes } from "./modules/legal/routes";
import { mediaRoutes } from "./modules/media/routes";
import { moderationRoutes } from "./modules/moderation/routes";
import { notificationRoutes } from "./modules/notifications/routes";
import { offerRoutes } from "./modules/offers/routes";
import { orderRoutes } from "./modules/orders/routes";
import { productRoutes } from "./modules/products/routes";
import { reportRoutes } from "./modules/reports/routes";
import { reviewRoutes } from "./modules/reviews/routes";
import { searchRoutes } from "./modules/search/routes";
import { sellerRoutes } from "./modules/sellers/routes";
import { userRoutes } from "./modules/users/routes";
import { walletRoutes } from "./modules/wallet/routes";
import { wishlistRoutes } from "./modules/wishlist/routes";

export const apiRoutes = createRouter()
  .route("/", healthRoutes)
  .route("/", authRoutes)
  .route("/", userRoutes)
  .route("/", addressRoutes)
  .route("/", wishlistRoutes)
  .route("/", productRoutes)
  .route("/", catalogRoutes)
  .route("/", searchRoutes)
  .route("/", sellerRoutes)
  .route("/", legalRoutes)
  .route("/", adminRoutes)
  .route("/", moderationRoutes)
  .route("/", blockRoutes)
  .route("/", notificationRoutes)
  .route("/", chatRoutes)
  .route("/", offerRoutes)
  .route("/", orderRoutes)
  .route("/", bankAccountRoutes)
  .route("/", walletRoutes)
  .route("/", disputeRoutes)
  .route("/", reviewRoutes)
  .route("/", reportRoutes)
  .route("/", mediaRoutes)
  .route("/", eventRoutes);

export type ApiRoutes = typeof apiRoutes;
