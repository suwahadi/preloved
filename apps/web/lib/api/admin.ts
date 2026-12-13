import "server-only";
import type { InferResponseType } from "hono/client";
import { isApiError, unwrap } from "./errors";
import { sessionApi } from "./server";

type Client = Awaited<ReturnType<typeof sessionApi>>;
type Admin = Client["admin"];
type Query = Record<string, string>;

export type AdminDashboard = InferResponseType<Admin["dashboard"]["$get"], 200>["data"];
export type SystemMetrics = InferResponseType<Admin["system"]["$get"], 200>["data"];
export type PlatformSettings = InferResponseType<Admin["settings"]["$get"], 200>["data"];
export type AdminSiteInfo = InferResponseType<Admin["site"]["$get"], 200>["data"];
export type AdminWithdrawalsPage = InferResponseType<Admin["withdrawals"]["$get"], 200>;
export type AdminWithdrawalDetail = InferResponseType<Admin["withdrawals"][":id"]["$get"], 200>["data"];
export type AdminDisputesPage = InferResponseType<Admin["disputes"]["$get"], 200>;
export type AdminDisputeDetail = InferResponseType<Admin["disputes"][":id"]["$get"], 200>["data"];
export type AdminOrdersPage = InferResponseType<Admin["orders"]["$get"], 200>;
export type AdminOrderDetail = InferResponseType<Admin["orders"][":orderNumber"]["$get"], 200>["data"];
export type AdminProductsPage = InferResponseType<Admin["products"]["$get"], 200>;
export type AdminUsersPage = InferResponseType<Admin["users"]["$get"], 200>;
export type AdminUserDetail = InferResponseType<Admin["users"][":id"]["$get"], 200>["data"];
export type AdminReportsPage = InferResponseType<Admin["reports"]["$get"], 200>;
export type AdminReportDetail = InferResponseType<Admin["reports"][":id"]["$get"], 200>["data"];
export type AdminReviewsPage = InferResponseType<Admin["reviews"]["$get"], 200>;
export type AdminBrandsPage = InferResponseType<Admin["brands"]["$get"], 200>;
export type AdminCategory = InferResponseType<Admin["categories"]["$get"], 200>["data"][number];
export type AdminHeroSlide = InferResponseType<Admin["hero-slides"]["$get"], 200>["data"][number];
export type AdminStyle = InferResponseType<Admin["styles"]["$get"], 200>["data"][number];
export type AdminSize = InferResponseType<Admin["sizes"]["$get"], 200>["data"][number];
export type AdminColor = InferResponseType<Admin["colors"]["$get"], 200>["data"][number];
export type BlockedKeyword = InferResponseType<Admin["blocked-keywords"]["$get"], 200>["data"][number];
export type LegalDocument = InferResponseType<Admin["legal-documents"]["$get"], 200>["data"][number];
export type ReconciliationPage = InferResponseType<Admin["reconciliation-runs"]["$get"], 200>;
export type ReconciliationRun = ReconciliationPage["data"][number];
export type AuditLogsPage = InferResponseType<Admin["audit-logs"]["$get"], 200>;

async function admin(): Promise<Admin> {
  return (await sessionApi()).admin;
}

async function orNull<T>(load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch (error) {
    if (isApiError(error) && [404, 422].includes(error.status)) return null;
    throw error;
  }
}

export type DashboardPeriod = "day" | "week" | "month";

export async function loadAdminDashboard(period: DashboardPeriod): Promise<AdminDashboard> {
  return (await unwrap((await admin()).dashboard.$get({ query: { period } }))).data;
}

export async function loadSystemMetrics(): Promise<SystemMetrics> {
  return (await unwrap((await admin()).system.$get())).data;
}

export async function loadPlatformSettings(): Promise<PlatformSettings> {
  return (await unwrap((await admin()).settings.$get())).data;
}

export async function loadAdminSiteInfo(): Promise<AdminSiteInfo> {
  return (await unwrap((await admin()).site.$get())).data;
}

export async function loadAdminWithdrawals(query: Query): Promise<AdminWithdrawalsPage> {
  return unwrap((await admin()).withdrawals.$get({ query }));
}

export async function loadAdminWithdrawal(id: string): Promise<AdminWithdrawalDetail | null> {
  const client = await admin();
  return orNull(async () => (await unwrap(client.withdrawals[":id"].$get({ param: { id } }))).data);
}

export async function loadAdminDisputes(query: Query): Promise<AdminDisputesPage> {
  return unwrap((await admin()).disputes.$get({ query }));
}

export async function loadAdminDispute(id: string): Promise<AdminDisputeDetail | null> {
  const client = await admin();
  return orNull(async () => (await unwrap(client.disputes[":id"].$get({ param: { id } }))).data);
}

export async function loadAdminOrders(query: Query): Promise<AdminOrdersPage> {
  return unwrap((await admin()).orders.$get({ query }));
}

export async function loadAdminOrder(orderNumber: string): Promise<AdminOrderDetail | null> {
  const client = await admin();
  return orNull(
    async () => (await unwrap(client.orders[":orderNumber"].$get({ param: { orderNumber } }))).data,
  );
}

export async function loadAdminProducts(query: Query): Promise<AdminProductsPage> {
  return unwrap((await admin()).products.$get({ query }));
}

export async function loadAdminUsers(query: Query): Promise<AdminUsersPage> {
  return unwrap((await admin()).users.$get({ query }));
}

export async function loadAdminUser(id: string): Promise<AdminUserDetail | null> {
  const client = await admin();
  return orNull(async () => (await unwrap(client.users[":id"].$get({ param: { id } }))).data);
}

export async function loadAdminReports(query: Query): Promise<AdminReportsPage> {
  return unwrap((await admin()).reports.$get({ query }));
}

export async function loadAdminReport(id: string): Promise<AdminReportDetail | null> {
  const client = await admin();
  return orNull(async () => (await unwrap(client.reports[":id"].$get({ param: { id } }))).data);
}

export async function loadAdminReviews(query: Query): Promise<AdminReviewsPage> {
  return unwrap((await admin()).reviews.$get({ query }));
}

export async function loadAdminBrands(query: Query): Promise<AdminBrandsPage> {
  return unwrap((await admin()).brands.$get({ query }));
}

export async function loadAdminCategories(): Promise<AdminCategory[]> {
  return (await unwrap((await admin()).categories.$get())).data;
}

export async function loadAdminHeroSlides(): Promise<AdminHeroSlide[]> {
  return (await unwrap((await admin())["hero-slides"].$get())).data;
}

export async function loadAdminStyles(): Promise<AdminStyle[]> {
  return (await unwrap((await admin()).styles.$get())).data;
}

export async function loadAdminSizes(): Promise<AdminSize[]> {
  return (await unwrap((await admin()).sizes.$get())).data;
}

export async function loadAdminColors(): Promise<AdminColor[]> {
  return (await unwrap((await admin()).colors.$get())).data;
}

export async function loadBlockedKeywords(): Promise<BlockedKeyword[]> {
  return (await unwrap((await admin())["blocked-keywords"].$get())).data;
}

export async function loadLegalDocuments(): Promise<LegalDocument[]> {
  return (await unwrap((await admin())["legal-documents"].$get({ query: {} }))).data;
}

export async function loadReconciliationRuns(query: Query): Promise<ReconciliationPage> {
  return unwrap((await admin())["reconciliation-runs"].$get({ query }));
}

export async function loadAuditLogs(query: Query): Promise<AuditLogsPage> {
  return unwrap((await admin())["audit-logs"].$get({ query }));
}
