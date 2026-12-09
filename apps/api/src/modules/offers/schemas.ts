import { z } from "@hono/zod-openapi";
import { OfferSchema } from "../chat/schemas";

const amountField = z
  .number({ error: "Nominal tawaran wajib diisi." })
  .int({ error: "Nominal harus bilangan bulat." })
  .positive({ error: "Nominal harus lebih dari 0." })
  .max(1_000_000_000_000);

export const ProductIdParamSchema = z.object({ id: z.uuid() });

export const CreateOfferBodySchema = z.object({ amount: amountField }).openapi("CreateOffer");

export const RespondOfferBodySchema = z
  .object({
    action: z.enum(["accept", "reject", "counter"]),
    amount: amountField.optional(),
  })
  .refine((body) => body.action !== "counter" || body.amount !== undefined, {
    error: "Nominal tawaran balik wajib diisi.",
    path: ["amount"],
  })
  .openapi("RespondOffer");

export const OfferResultSchema = z
  .object({ conversation_id: z.uuid(), offer: OfferSchema })
  .openapi("OfferResult");

export type RespondOfferBody = z.infer<typeof RespondOfferBodySchema>;
export type OfferResult = z.infer<typeof OfferResultSchema>;
