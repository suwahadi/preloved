import { placeholderKeys, Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function PageSkeleton() {
  return (
    <SkeletonRegion className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-8">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-4 w-full max-w-md" />
      <Skeleton className="mt-2 h-40 w-full rounded-lg" />
      <Skeleton className="h-24 w-full rounded-lg" />
    </SkeletonRegion>
  );
}

const legalLineWidths = ["w-full", "w-11/12", "w-10/12", "w-4/5", "w-9/12", "w-2/3"];

export function LegalSkeleton() {
  return (
    <SkeletonRegion className="mx-auto max-w-6xl px-4 py-10 md:py-8">
      <div className="flex flex-col gap-3 md:rounded-lg md:border md:border-border md:p-8 lg:p-10">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-4 w-48" />
        <Skeleton className="mt-6 h-6 w-56" />
        {legalLineWidths.map((width) => (
          <Skeleton key={width} className={cn("h-4", width)} />
        ))}
      </div>
    </SkeletonRegion>
  );
}

export function InboxSkeleton() {
  return (
    <SkeletonRegion className="mx-auto max-w-3xl px-4 py-6">
      <Skeleton className="h-8 w-32" />
      <div className="mt-4 flex gap-2">
        <Skeleton className="h-8 w-20 rounded-full" />
        <Skeleton className="h-8 w-24 rounded-full" />
      </div>
      <div className="mt-4">
        <ListRowsSkeleton rows={6} />
      </div>
    </SkeletonRegion>
  );
}

const bubbleWidths = ["w-2/3", "w-1/2", "w-3/5", "w-2/5", "w-1/2"];

export function ConversationSkeleton() {
  return (
    <SkeletonRegion className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      <Skeleton className="h-4 w-24" />
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 rounded-full" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3 w-24" />
        </div>
      </div>
      <Skeleton className="h-20 w-full rounded-lg" />
      <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
        {placeholderKeys(bubbleWidths.length).map((key, index) => (
          <Skeleton
            key={key}
            className={cn("h-10 rounded-2xl", bubbleWidths[index], index % 2 === 1 && "self-end")}
          />
        ))}
      </div>
      <Skeleton className="h-11 w-full" />
    </SkeletonRegion>
  );
}

export function ListRowsSkeleton({ rows = 5, withThumb = true }: { rows?: number; withThumb?: boolean }) {
  return (
    <ul aria-hidden="true" className="flex flex-col divide-y divide-border rounded-lg border border-border">
      {placeholderKeys(rows).map((key) => (
        <li key={key} className="flex items-center gap-3 p-3">
          {withThumb ? <Skeleton className="size-14 shrink-0 rounded-md" /> : null}
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="h-6 w-20 rounded-full" />
        </li>
      ))}
    </ul>
  );
}

export function TableSkeleton({ rows = 8, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div aria-hidden="true" className="overflow-hidden rounded-lg border border-border">
      <div className="flex gap-4 bg-muted/60 px-4 py-3">
        {placeholderKeys(columns).map((key) => (
          <Skeleton key={key} className="h-3 flex-1 bg-border" />
        ))}
      </div>
      {placeholderKeys(rows).map((row) => (
        <div key={row} className="flex gap-4 border-t border-border px-4 py-4">
          {placeholderKeys(columns).map((key) => (
            <Skeleton key={key} className="h-4 flex-1" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function FormSkeleton({ fields = 4 }: { fields?: number }) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-4 rounded-lg border border-border p-4">
      {placeholderKeys(fields).map((key) => (
        <div key={key} className="flex flex-col gap-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
      <Skeleton className="h-10 w-28" />
    </div>
  );
}
