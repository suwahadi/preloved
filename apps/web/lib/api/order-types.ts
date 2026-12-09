import type { InferResponseType } from "hono/client";
import type { Api } from "./client";

export type OrdersPage = InferResponseType<Api["orders"]["$get"], 200>;
export type OrderSummary = OrdersPage["data"][number];
export type OrderDetail = InferResponseType<Api["orders"][":orderNumber"]["$get"], 200>["data"];
export type CheckoutPreview = InferResponseType<Api["orders"]["checkout-preview"]["$get"], 200>["data"];
export type CheckoutResult = InferResponseType<Api["orders"]["checkout"]["$post"], 201>["data"];
export type Invoice = InferResponseType<Api["orders"][":orderNumber"]["invoice"]["$get"], 200>["data"];
export type OrderRole = "buying" | "selling";
