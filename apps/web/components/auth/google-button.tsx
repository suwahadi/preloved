import { buttonVariants } from "@/components/ui/button";
import { copy } from "@/lib/copy";
import { publicEnv } from "@/lib/env";
import { cn } from "@/lib/utils";

export function googleStartUrl(next: string): string {
  const url = new URL(`${publicEnv.apiUrl}/api/v1/auth/google/start`);
  url.searchParams.set("next", next);
  return url.toString();
}

export function GoogleButton({ next }: { next: string }) {
  return (
    <a href={googleStartUrl(next)} className={cn(buttonVariants({ variant: "outline" }), "w-full")}>
      {copy.auth.google}
    </a>
  );
}

export function OrDivider() {
  return (
    <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground">
      <span className="h-px flex-1 bg-border" />
      {copy.common.or}
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}
