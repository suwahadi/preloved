import { handleUpdateLocationJob } from "../modules/addresses/service";
import { sendChatDigests } from "../modules/chat/digest";
import { handleDeleteObjectsJob, sweepOrphanMedia } from "../modules/media/service";
import {
  handleAcceptedExpireJob,
  handleAcceptedReminderJob,
  handleOfferExpireJob,
  sweepExpiredOffers,
} from "../modules/offers/service";
import { sendDailySummary } from "../modules/reports/service";
import { registerJobDefinitions } from "./registry";

export function registerAllJobs(): void {
  registerJobDefinitions([
    { name: "media.delete-objects", handler: handleDeleteObjectsJob, retryLimit: 5, retryBackoff: true },
    {
      name: "media.orphan-sweep",
      handler: async () => {
        await sweepOrphanMedia();
      },
      cron: "0 3 * * *",
    },
    { name: "product.update-location", handler: handleUpdateLocationJob },
    { name: "offer.expire", handler: handleOfferExpireJob },
    { name: "offer.accepted-expire", handler: handleAcceptedExpireJob },
    { name: "offer.accepted-expiring-reminder", handler: handleAcceptedReminderJob },
    {
      name: "order.sweep-timers",
      handler: async () => {
        await sweepExpiredOffers();
      },
      cron: "*/10 * * * *",
    },
    {
      name: "chat.unread-digest",
      handler: async () => {
        await sendChatDigests();
      },
      cron: "*/5 * * * *",
    },
    { name: "reports.daily-summary", handler: sendDailySummary, cron: "0 8 * * *" },
  ]);
}
