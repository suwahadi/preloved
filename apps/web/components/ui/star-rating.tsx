import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";

export const starFilledClass = "text-dot-warning";
export const starEmptyClass = "text-muted-foreground/30";

export function StarRating({ rating, className }: { rating: number; className?: string }) {
  const filled = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <span
      role="img"
      aria-label={copy.reviews.ratingOf(filled)}
      className={cn("inline-flex whitespace-nowrap leading-none tracking-wide", className)}
    >
      <span aria-hidden="true" className={starFilledClass}>
        {"★".repeat(filled)}
      </span>
      <span aria-hidden="true" className={starEmptyClass}>
        {"★".repeat(5 - filled)}
      </span>
    </span>
  );
}
