import "server-only";
import { publicEnv } from "./env";

export const serverEnv = {
  apiInternalUrl: (process.env.API_INTERNAL_URL ?? publicEnv.apiUrl).replace(/\/+$/, ""),
  appEnv: process.env.APP_ENV ?? "development",
  productMaxImages: Number(process.env.PRODUCT_MAX_IMAGES ?? "10") || 10,
} as const;
