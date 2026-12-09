import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { copy } from "@/lib/copy";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-20 text-center">
      <h1 className="text-2xl font-semibold">{copy.common.notFoundTitle}</h1>
      <p className="text-muted-foreground">{copy.common.notFoundBody}</p>
      <Link href="/" className={buttonVariants()}>
        {copy.auth.goHome}
      </Link>
    </div>
  );
}
