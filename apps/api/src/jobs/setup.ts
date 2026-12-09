import { handleUpdateLocationJob } from "../modules/addresses/service";
import { handleDeleteObjectsJob, sweepOrphanMedia } from "../modules/media/service";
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
  ]);
}
