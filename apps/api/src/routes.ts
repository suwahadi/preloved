import { createRouter } from "./lib/openapi";
import { adminRoutes } from "./modules/admin/routes";
import { authRoutes } from "./modules/auth/routes";
import { catalogRoutes } from "./modules/catalog/routes";
import { healthRoutes } from "./modules/health/routes";
import { legalRoutes } from "./modules/legal/routes";
import { userRoutes } from "./modules/users/routes";

export const apiRoutes = createRouter()
  .route("/", healthRoutes)
  .route("/", authRoutes)
  .route("/", userRoutes)
  .route("/", catalogRoutes)
  .route("/", legalRoutes)
  .route("/", adminRoutes);

export type ApiRoutes = typeof apiRoutes;
