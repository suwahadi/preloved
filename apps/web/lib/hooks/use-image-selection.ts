"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { copy } from "../copy";
import { ImageFileError, prepareImage, splitByRoom } from "../upload";

export type SelectedImage = { id: string; file: File; url: string; name: string };

let sequence = 0;

function nextId(): string {
  sequence += 1;
  return `image-${sequence}`;
}

export function useImageSelection(max: number) {
  const [items, setItems] = useState<SelectedImage[]>([]);
  const [issues, setIssues] = useState<string[]>([]);
  const [preparing, setPreparing] = useState(false);
  const urls = useRef(new Set<string>());

  useEffect(() => {
    const owned = urls.current;
    return () => {
      for (const url of owned) URL.revokeObjectURL(url);
      owned.clear();
    };
  }, []);

  const release = useCallback((url: string) => {
    URL.revokeObjectURL(url);
    urls.current.delete(url);
  }, []);

  const add = useCallback(
    async (files: File[], room = max - items.length): Promise<SelectedImage[]> => {
      if (files.length === 0) return [];
      const { accepted, skipped } = splitByRoom(files, room);
      const nextIssues: string[] = [];
      const added: SelectedImage[] = [];
      setPreparing(true);
      for (const file of accepted) {
        try {
          const prepared = await prepareImage(file);
          const url = URL.createObjectURL(prepared);
          urls.current.add(url);
          added.push({ id: nextId(), file: prepared, url, name: file.name });
        } catch (error) {
          nextIssues.push(
            error instanceof ImageFileError ? error.message : copy.upload.unreadable(file.name),
          );
        }
      }
      if (skipped > 0) nextIssues.push(copy.upload.skipped(skipped, max));
      setPreparing(false);
      setIssues(nextIssues);
      setItems((current) => [...current, ...added]);
      return added;
    },
    [items.length, max],
  );

  const remove = useCallback(
    (id: string) => {
      setItems((current) => {
        const target = current.find((item) => item.id === id);
        if (target) release(target.url);
        return current.filter((item) => item.id !== id);
      });
    },
    [release],
  );

  const clear = useCallback(() => {
    setItems((current) => {
      for (const item of current) release(item.url);
      return [];
    });
    setIssues([]);
  }, [release]);

  return { items, issues, preparing, add, remove, clear, setIssues };
}
