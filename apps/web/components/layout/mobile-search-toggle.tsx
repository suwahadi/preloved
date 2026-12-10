"use client";

import { Search, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";
import { headerItemClass, NavIcon } from "./nav-item";
import { SearchBar } from "./search-bar";

const panelId = "mobile-search-panel";

export function MobileSearchToggle() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [seenPath, setSeenPath] = useState(pathname);
  const button = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);

  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    flushSync(() => setOpen(true));
    input.current?.focus();
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? copy.catalog.searchClose : copy.catalog.searchOpen}
        onClick={toggle}
        className={cn(headerItemClass, "sm:hidden", open && "text-foreground")}
      >
        <NavIcon icon={open ? X : Search} />
      </button>
      <div
        id={panelId}
        className={cn(
          "absolute inset-x-0 top-full border-b border-border bg-background px-4 py-2 shadow-sm duration-200 ease-out motion-reduce:transition-none sm:hidden",
          open
            ? "visible translate-y-0 opacity-100 transition-[opacity,transform]"
            : "invisible -translate-y-2 opacity-0 transition-[opacity,transform,visibility]",
        )}
      >
        <SearchBar id="site-search-mobile" inputRef={input} onSubmit={() => setOpen(false)} />
      </div>
    </>
  );
}
