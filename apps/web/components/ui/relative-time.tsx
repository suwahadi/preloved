import { formatRelativeTime } from "@preloved/shared";

export function RelativeTime({ value, className }: { value: string; className?: string }) {
  return (
    <time dateTime={value} className={className} suppressHydrationWarning>
      {formatRelativeTime(value)}
    </time>
  );
}
