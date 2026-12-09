import { placeholderKeys, Skeleton, SkeletonRegion } from "@/components/ui/skeleton";

export function ProductCardSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="aspect-[4/5] rounded-lg" />
      <Skeleton className="h-4 w-4/5" />
      <Skeleton className="h-4 w-1/3" />
      <Skeleton className="h-3 w-1/2" />
    </div>
  );
}

export function ProductGridItemsSkeleton({ count }: { count: number }) {
  return (
    <ul aria-hidden="true" className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
      {placeholderKeys(count).map((key) => (
        <li key={key}>
          <ProductCardSkeleton />
        </li>
      ))}
    </ul>
  );
}

export function ProductGridSkeleton({ count = 8, label }: { count?: number; label?: string }) {
  return (
    <SkeletonRegion label={label}>
      <ProductGridItemsSkeleton count={count} />
    </SkeletonRegion>
  );
}

function FilterSkeleton() {
  return (
    <div className="hidden flex-col gap-5 lg:flex">
      {placeholderKeys(4).map((key) => (
        <div key={key} className="flex flex-col gap-2">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-3 w-3/4" />
          <Skeleton className="h-3 w-2/3" />
          <Skeleton className="h-3 w-3/5" />
        </div>
      ))}
    </div>
  );
}

export function ListingPageSkeleton({ withFilters = true }: { withFilters?: boolean }) {
  return (
    <SkeletonRegion className="mx-auto max-w-6xl px-4 py-6">
      <Skeleton className="h-8 w-56" />
      <div className={withFilters ? "mt-6 grid gap-6 lg:grid-cols-[240px_1fr]" : "mt-6"}>
        {withFilters ? (
          <div>
            <Skeleton className="h-9 w-28 lg:hidden" />
            <FilterSkeleton />
          </div>
        ) : null}
        <div>
          <div className="mb-4 flex items-center justify-between gap-3">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-9 w-40" />
          </div>
          <ProductGridItemsSkeleton count={8} />
        </div>
      </div>
    </SkeletonRegion>
  );
}

export function SellerPageSkeleton() {
  return (
    <SkeletonRegion>
      <div className="mx-auto max-w-6xl px-4 pt-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <Skeleton className="size-20 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-4 w-64" />
          </div>
          <Skeleton className="h-8 w-24" />
        </div>
        <Skeleton className="mt-6 h-20 w-full sm:max-w-lg" />
      </div>
      <div className="mx-auto max-w-6xl px-4 py-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-9 w-40" />
        </div>
        <ProductGridItemsSkeleton count={8} />
      </div>
    </SkeletonRegion>
  );
}

export function ProductDetailSkeleton() {
  return (
    <SkeletonRegion className="mx-auto max-w-6xl px-4 py-6">
      <Skeleton className="h-4 w-64" />
      <div className="mt-4 grid gap-8 lg:grid-cols-[minmax(0,560px)_1fr]">
        <div className="flex flex-col gap-3">
          <Skeleton className="aspect-[4/5] w-full rounded-lg" />
          <div className="flex gap-2">
            {placeholderKeys(4).map((key) => (
              <Skeleton key={key} className="size-16 rounded-md" />
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-7 w-4/5" />
            <Skeleton className="h-8 w-40" />
            <Skeleton className="h-4 w-1/2" />
          </div>
          <div className="flex gap-3">
            <Skeleton className="h-8 w-32" />
            <Skeleton className="h-8 w-24" />
          </div>
          <Skeleton className="h-16 w-full" />
          <div className="flex flex-col gap-2">
            {placeholderKeys(6).map((key) => (
              <Skeleton key={key} className="h-4 w-2/3" />
            ))}
          </div>
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    </SkeletonRegion>
  );
}

export function HomeSkeleton() {
  return (
    <SkeletonRegion className="mx-auto max-w-6xl px-4">
      <div className="flex flex-col gap-4 py-10 sm:py-14">
        <Skeleton className="h-10 w-full max-w-xl" />
        <Skeleton className="h-5 w-full max-w-md" />
      </div>
      <Skeleton className="h-6 w-32" />
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {placeholderKeys(8).map((key) => (
          <Skeleton key={key} className="h-20 rounded-lg" />
        ))}
      </div>
      <div className="py-6">
        <Skeleton className="mb-4 h-6 w-40" />
        <ProductGridItemsSkeleton count={4} />
      </div>
    </SkeletonRegion>
  );
}
