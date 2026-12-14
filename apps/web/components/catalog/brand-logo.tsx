import { brandInitials } from "@/lib/brand-initials";
import { cn } from "@/lib/utils";

export function BrandLogo({
  name,
  logoUrl,
  className,
}: {
  name: string;
  logoUrl: string | null;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      data-brand-logo={logoUrl ? "image" : "initials"}
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white font-bold leading-none text-foreground ring-1 ring-black/5",
        className,
      )}
    >
      {logoUrl ? (
        <img
          src={logoUrl}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-full object-contain p-[14%]"
        />
      ) : (
        brandInitials(name)
      )}
    </span>
  );
}
