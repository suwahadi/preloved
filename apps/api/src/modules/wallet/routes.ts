import { createRoute, z } from "@hono/zod-openapi";
import {
  cookieAuth,
  createRouter,
  cursorEnvelope,
  dataEnvelope,
  errorResponses,
  IdempotencyHeaderSchema,
  jsonContent,
  jsonRequestBody,
  multipartRequestBody,
  offsetEnvelope,
  PaginationQuerySchema,
  UuidParamSchema,
  uploadErrorResponses,
} from "../../lib/openapi";
import { requireAdmin, requireVerified } from "../../middleware/auth";
import { auditContext } from "../admin/audit";
import { readUploadFiles } from "../media/service";
import * as admin from "./admin";
import {
  AdjustmentBodySchema,
  AdjustmentResultSchema,
  AdminWithdrawalDetailSchema,
  AdminWithdrawalSchema,
  LedgerEntrySchema,
  LedgerQuerySchema,
  OptionalReasonBodySchema,
  ReasonBodySchema,
  ReconciliationRunSchema,
  UserIdParamSchema,
  WalletSchema,
  WithdrawalBodySchema,
  WithdrawalSchema,
  WithdrawalsQuerySchema,
} from "./schemas";
import * as service from "./service";

const tags = ["Wallet"];
const adminTags = ["Admin"];
const AdminWithdrawalEnvelope = dataEnvelope(AdminWithdrawalSchema);

export const walletRoutes = createRouter()
  .openapi(
    createRoute({
      method: "get",
      path: "/wallet",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      responses: { 200: jsonContent(dataEnvelope(WalletSchema), "Saldo wallet"), ...errorResponses },
    }),
    async (c) => c.json({ data: await service.getWallet(c.var.user.id) }, 200),
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/wallet/ledger",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { query: LedgerQuerySchema },
      responses: { 200: jsonContent(cursorEnvelope(LedgerEntrySchema), "Riwayat saldo"), ...errorResponses },
    }),
    async (c) => c.json(await service.listLedger(c.var.user.id, c.req.valid("query")), 200),
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/wallet/withdrawals",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { query: PaginationQuerySchema },
      responses: {
        200: jsonContent(offsetEnvelope(WithdrawalSchema), "Riwayat penarikan"),
        ...errorResponses,
      },
    }),
    async (c) => c.json(await service.listWithdrawals(c.var.user.id, c.req.valid("query")), 200),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/wallet/withdrawals",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { headers: IdempotencyHeaderSchema, ...jsonRequestBody(WithdrawalBodySchema) },
      responses: {
        200: jsonContent(dataEnvelope(WithdrawalSchema), "Permintaan ulang yang sama"),
        201: jsonContent(dataEnvelope(WithdrawalSchema), "Penarikan diajukan"),
        ...errorResponses,
      },
    }),
    async (c) => {
      const result = await service.requestWithdrawal(
        c.var.user.id,
        c.req.valid("header")["idempotency-key"],
        c.req.valid("json"),
      );
      return result.replayed
        ? c.json({ data: result.withdrawal }, 200)
        : c.json({ data: result.withdrawal }, 201);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/admin/withdrawals",
      tags: adminTags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: { query: WithdrawalsQuerySchema },
      responses: {
        200: jsonContent(offsetEnvelope(AdminWithdrawalSchema), "Antrean penarikan"),
        ...errorResponses,
      },
    }),
    async (c) => c.json(await admin.listAdminWithdrawals(c.req.valid("query")), 200),
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/admin/withdrawals/{id}",
      tags: adminTags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: { params: UuidParamSchema },
      responses: {
        200: jsonContent(dataEnvelope(AdminWithdrawalDetailSchema), "Detail penarikan"),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json({ data: await admin.getAdminWithdrawal(auditContext(c), c.req.valid("param").id) }, 200),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/admin/withdrawals/{id}/process",
      tags: adminTags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: { params: UuidParamSchema, ...jsonRequestBody(OptionalReasonBodySchema) },
      responses: { 200: jsonContent(AdminWithdrawalEnvelope, "Penarikan diproses"), ...errorResponses },
    }),
    async (c) =>
      c.json(
        {
          data: await admin.processWithdrawal(
            auditContext(c),
            c.req.valid("param").id,
            c.req.valid("json").reason ?? null,
          ),
        },
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/admin/withdrawals/{id}/complete",
      tags: adminTags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: { params: UuidParamSchema, ...multipartRequestBody },
      responses: {
        200: jsonContent(AdminWithdrawalEnvelope, "Penarikan selesai"),
        ...errorResponses,
        ...uploadErrorResponses,
      },
    }),
    async (c) => {
      const [proof] = await readUploadFiles(c, 1);
      if (!proof) throw new Error("proof missing");
      return c.json(
        { data: await admin.completeWithdrawal(auditContext(c), c.req.valid("param").id, proof) },
        200,
      );
    },
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/admin/withdrawals/{id}/reject",
      tags: adminTags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: { params: UuidParamSchema, ...jsonRequestBody(ReasonBodySchema) },
      responses: { 200: jsonContent(AdminWithdrawalEnvelope, "Penarikan ditolak"), ...errorResponses },
    }),
    async (c) =>
      c.json(
        {
          data: await admin.rejectWithdrawal(
            auditContext(c),
            c.req.valid("param").id,
            c.req.valid("json").reason,
          ),
        },
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/admin/bank-accounts/{id}/verify",
      tags: adminTags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: { params: UuidParamSchema, ...jsonRequestBody(OptionalReasonBodySchema) },
      responses: {
        200: jsonContent(
          dataEnvelope(z.object({ id: z.uuid(), is_verified: z.boolean() })),
          "Rekening terverifikasi",
        ),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(
        {
          data: await admin.verifyBankAccount(
            auditContext(c),
            c.req.valid("param").id,
            c.req.valid("json").reason ?? null,
          ),
        },
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/admin/wallets/{userId}/adjustments",
      tags: adminTags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: {
        params: UserIdParamSchema,
        headers: IdempotencyHeaderSchema,
        ...jsonRequestBody(AdjustmentBodySchema),
      },
      responses: {
        200: jsonContent(dataEnvelope(AdjustmentResultSchema), "Permintaan ulang yang sama"),
        201: jsonContent(dataEnvelope(AdjustmentResultSchema), "Koreksi saldo dicatat"),
        ...errorResponses,
      },
    }),
    async (c) => {
      const outcome = await admin.adjustWallet(
        auditContext(c),
        c.req.valid("param").userId,
        c.req.valid("header")["idempotency-key"],
        c.req.valid("json"),
      );
      return outcome.replayed ? c.json({ data: outcome.result }, 200) : c.json({ data: outcome.result }, 201);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/admin/reconciliation-runs",
      tags: adminTags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: { query: PaginationQuerySchema },
      responses: {
        200: jsonContent(offsetEnvelope(ReconciliationRunSchema), "Hasil rekonsiliasi"),
        ...errorResponses,
      },
    }),
    async (c) => c.json(await admin.listReconciliationRuns(c.req.valid("query")), 200),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/admin/reconciliation-runs",
      tags: adminTags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      responses: {
        201: jsonContent(dataEnvelope(ReconciliationRunSchema), "Rekonsiliasi dijalankan"),
        ...errorResponses,
      },
    }),
    async (c) => c.json({ data: await admin.runReconciliation(auditContext(c)) }, 201),
  );
