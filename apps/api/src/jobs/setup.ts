import { setJobExhaustedHandler } from "../lib/jobs/queue";
import { handleUpdateLocationJob } from "../modules/addresses/service";
import { reencryptBankData } from "../modules/bank-accounts/reencrypt";
import { sendChatDigests } from "../modules/chat/digest";
import { sweepDisputeTimers } from "../modules/disputes/admin";
import { handleReturnDeadlinesJob, handleSellerResponseDeadlineJob } from "../modules/disputes/jobs";
import { handleReindexSearchJob } from "../modules/master-data/service";
import { handleDeleteObjectsJob, sweepOrphanMedia } from "../modules/media/service";
import { alertJobExhausted } from "../modules/notifications/system-alerts";
import {
  handleAcceptedExpireJob,
  handleAcceptedReminderJob,
  handleOfferExpireJob,
  sweepExpiredOffers,
} from "../modules/offers/service";
import {
  handleAutoCompleteJob,
  handleAutoCompleteReminderJob,
  handleExpirePaymentJob,
  handleReconcilePendingJob,
  handleShipDeadlineJob,
  handleShipDeadlineReminderJob,
  sweepOrderTimers,
} from "../modules/orders/jobs";
import { sendDailySummary } from "../modules/reports/service";
import { runWalletReconciliation } from "../modules/wallet/reconcile";
import { registerJobDefinitions } from "./registry";

export function registerAllJobs(): void {
  setJobExhaustedHandler(alertJobExhausted);
  registerJobDefinitions([
    { name: "media.delete-objects", handler: handleDeleteObjectsJob, retryLimit: 5, retryBackoff: true },
    {
      name: "media.orphan-sweep",
      handler: async () => {
        await sweepOrphanMedia();
      },
      cron: "0 3 * * *",
    },
    {
      name: "bank.reencrypt",
      handler: async () => {
        await reencryptBankData();
      },
      cron: "45 4 * * *",
    },
    { name: "product.update-location", handler: handleUpdateLocationJob },
    { name: "product.reindex-search", handler: handleReindexSearchJob },
    { name: "offer.expire", handler: handleOfferExpireJob },
    { name: "offer.accepted-expire", handler: handleAcceptedExpireJob },
    { name: "offer.accepted-expiring-reminder", handler: handleAcceptedReminderJob },
    {
      name: "order.sweep-timers",
      handler: async () => {
        await sweepExpiredOffers();
        await sweepOrderTimers();
        await sweepDisputeTimers();
      },
      cron: "*/10 * * * *",
    },
    { name: "order.expire-payment", handler: handleExpirePaymentJob },
    { name: "dispute.seller-response-deadline", handler: handleSellerResponseDeadlineJob },
    { name: "dispute.return-deadlines", handler: handleReturnDeadlinesJob },
    { name: "order.ship-deadline", handler: handleShipDeadlineJob },
    { name: "order.ship-deadline-reminder", handler: handleShipDeadlineReminderJob },
    { name: "order.auto-complete", handler: handleAutoCompleteJob },
    { name: "order.auto-complete-reminder", handler: handleAutoCompleteReminderJob },
    { name: "payment.reconcile-pending", handler: handleReconcilePendingJob, cron: "*/5 * * * *" },
    {
      name: "chat.unread-digest",
      handler: async () => {
        await sendChatDigests();
      },
      cron: "*/5 * * * *",
    },
    { name: "reports.daily-summary", handler: sendDailySummary, cron: "0 8 * * *" },
    {
      name: "wallet.reconcile",
      handler: async () => {
        await runWalletReconciliation();
      },
      cron: "0 2 * * *",
    },
  ]);
}
