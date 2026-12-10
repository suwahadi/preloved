"use client";

import { useCallback, useState } from "react";
import { isApiError } from "../api/errors";
import { copy } from "../copy";
import type { UploadProgressHandler } from "../upload";

export type QueueStatus = "waiting" | "uploading" | "processing" | "done" | "error";

export type QueueItem = {
  id: string;
  name: string;
  url: string;
  status: QueueStatus;
  percent: number;
  error: string | null;
};

export type QueueSource = { id: string; name: string; url: string; file: File };

export function useUploadQueue() {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [running, setRunning] = useState(false);

  const patch = useCallback((id: string, next: Partial<QueueItem>) => {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...next } : item)));
  }, []);

  const run = useCallback(
    async (
      sources: QueueSource[],
      upload: (file: File, onProgress: UploadProgressHandler) => Promise<unknown>,
    ): Promise<{ succeeded: string[]; failed: string[] }> => {
      setItems(
        sources.map((source) => ({
          id: source.id,
          name: source.name,
          url: source.url,
          status: "waiting",
          percent: 0,
          error: null,
        })),
      );
      setRunning(true);
      const succeeded: string[] = [];
      const failed: string[] = [];
      for (const source of sources) {
        patch(source.id, { status: "uploading", percent: 0 });
        try {
          await upload(source.file, (percent) =>
            patch(source.id, { percent, status: percent >= 100 ? "processing" : "uploading" }),
          );
          patch(source.id, { status: "done", percent: 100 });
          succeeded.push(source.id);
        } catch (error) {
          const message = isApiError(error) ? error.message : copy.common.unexpectedError;
          patch(source.id, { status: "error", error: copy.upload.failed(source.name, message) });
          failed.push(source.id);
        }
      }
      setRunning(false);
      return { succeeded, failed };
    },
    [patch],
  );

  const reset = useCallback(() => setItems([]), []);

  return { items, running, run, reset };
}
