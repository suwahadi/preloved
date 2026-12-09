import { createRoute, z } from "@hono/zod-openapi";
import {
  cookieAuth,
  createRouter,
  dataEnvelope,
  errorResponses,
  jsonContent,
  jsonRequestBody,
  OkSchema,
  UuidParamSchema,
} from "../../lib/openapi";
import { requireVerified } from "../../middleware/auth";
import { BankAccountBodySchema, BankAccountPatchBodySchema, BankAccountSchema } from "./schemas";
import * as service from "./service";

const tags = ["Bank Accounts"];
const BankAccountEnvelope = dataEnvelope(BankAccountSchema);

export const bankAccountRoutes = createRouter()
  .openapi(
    createRoute({
      method: "get",
      path: "/users/me/bank-accounts",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      responses: {
        200: jsonContent(dataEnvelope(z.array(BankAccountSchema)), "Daftar rekening"),
        ...errorResponses,
      },
    }),
    async (c) => c.json({ data: await service.listBankAccounts(c.var.user.id) }, 200),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/users/me/bank-accounts",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: jsonRequestBody(BankAccountBodySchema),
      responses: { 201: jsonContent(BankAccountEnvelope, "Rekening ditambahkan"), ...errorResponses },
    }),
    async (c) => c.json({ data: await service.createBankAccount(c.var.user.id, c.req.valid("json")) }, 201),
  )
  .openapi(
    createRoute({
      method: "patch",
      path: "/users/me/bank-accounts/{id}",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: UuidParamSchema, ...jsonRequestBody(BankAccountPatchBodySchema) },
      responses: { 200: jsonContent(BankAccountEnvelope, "Rekening diperbarui"), ...errorResponses },
    }),
    async (c) =>
      c.json(
        {
          data: await service.updateBankAccount(c.var.user.id, c.req.valid("param").id, c.req.valid("json")),
        },
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "delete",
      path: "/users/me/bank-accounts/{id}",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: UuidParamSchema },
      responses: { 200: jsonContent(OkSchema, "Rekening dihapus"), ...errorResponses },
    }),
    async (c) => {
      await service.deleteBankAccount(c.var.user.id, c.req.valid("param").id);
      return c.json({ data: { ok: true as const } }, 200);
    },
  );
