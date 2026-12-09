"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type ComponentProps,
  createContext,
  type FormEvent,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
  useTransition,
} from "react";
import { ProductGridSkeleton } from "@/components/skeletons/catalog";
import { copy } from "@/lib/copy";
import { type ListingQuery, listingHref, listingKeys } from "@/lib/listing-query";
import { useCloseFilterDrawer } from "./filter-drawer";

export type ListingNavigationKind = "results" | "more";

type NavigateOptions = { kind?: ListingNavigationKind; scroll?: boolean };

type ListingNavigation = {
  pendingKind: ListingNavigationKind | null;
  navigate: (href: string, options?: NavigateOptions) => void;
};

const ListingNavigationContext = createContext<ListingNavigation | null>(null);

export function ListingNavigationProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [kind, setKind] = useState<ListingNavigationKind>("results");
  const navigate = useCallback(
    (href: string, options: NavigateOptions = {}) => {
      const nextKind = options.kind ?? "results";
      setKind(nextKind);
      startTransition(() => {
        if (nextKind === "more") router.replace(href, { scroll: false });
        else router.push(href, { scroll: options.scroll ?? true });
      });
    },
    [router],
  );
  const value = useMemo(
    () => ({ pendingKind: isPending ? kind : null, navigate }),
    [isPending, kind, navigate],
  );
  return <ListingNavigationContext.Provider value={value}>{children}</ListingNavigationContext.Provider>;
}

export function useListingNavigation(): ListingNavigation {
  const router = useRouter();
  const context = useContext(ListingNavigationContext);
  return (
    context ?? {
      pendingKind: null,
      navigate: (href, options) => router.push(href, { scroll: options?.scroll ?? true }),
    }
  );
}

export function isPlainClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey &&
    !event.defaultPrevented &&
    (!event.currentTarget.target || event.currentTarget.target === "_self")
  );
}

export function ListingLink({
  href,
  scroll = true,
  onClick,
  ...props
}: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const { navigate } = useListingNavigation();
  const closeDrawer = useCloseFilterDrawer();
  return (
    <Link
      {...props}
      href={href}
      scroll={scroll}
      onClick={(event) => {
        onClick?.(event);
        if (!isPlainClick(event)) return;
        event.preventDefault();
        closeDrawer();
        navigate(href, { scroll: Boolean(scroll) });
      }}
    />
  );
}

export function formListingQuery(form: HTMLFormElement): ListingQuery {
  const data = new FormData(form);
  const query: ListingQuery = {};
  for (const key of listingKeys) {
    const values = data
      .getAll(key)
      .filter((value): value is string => typeof value === "string")
      .map((value) => value.trim())
      .filter((value) => value.length > 0);
    if (values.length > 0) query[key] = [...new Set(values)].join(",");
  }
  return query;
}

export function ListingFilterForm({
  path,
  children,
  className,
  label,
}: {
  path: string;
  children: ReactNode;
  className?: string;
  label: string;
}) {
  const { navigate } = useListingNavigation();
  const closeDrawer = useCloseFilterDrawer();
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    closeDrawer();
    navigate(listingHref(path, formListingQuery(event.currentTarget), {}));
  };
  return (
    <form method="get" action={path} className={className} aria-label={label} onSubmit={handleSubmit}>
      {children}
    </form>
  );
}

export function ListingResultsFrame({ children }: { children: ReactNode }) {
  const { pendingKind } = useListingNavigation();
  const pending = pendingKind === "results";
  return (
    <div className="relative" aria-busy={pending || undefined}>
      {children}
      {pending ? (
        <div className="absolute inset-0 z-20 animate-skeleton-in overflow-hidden bg-background">
          <ProductGridSkeleton label={copy.catalog.updatingResults} />
        </div>
      ) : null}
    </div>
  );
}
