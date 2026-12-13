"use client";

import { Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useCallback, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TextareaField } from "@/components/ui/select-field";
import { Sheet } from "@/components/ui/sheet";
import { starEmptyClass, starFilledClass } from "@/components/ui/star-rating";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";
import { cn } from "@/lib/utils";

const ratings = [1, 2, 3, 4, 5] as const;
const text = copy.reviews;

function ReviewForm({ orderNumber, onDone }: { orderNumber: string; onDone: () => void }) {
  const router = useRouter();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const submit = useAction(
    async () =>
      unwrap(
        api.orders[":orderNumber"].review.$post({
          param: { orderNumber },
          json: { rating, ...(comment.trim() ? { comment: comment.trim() } : {}) },
        }),
      ),
    { successToast: text.sent },
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await submit.run()) {
      onDone();
      router.refresh();
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      <fieldset className="flex flex-col items-center gap-2 text-center">
        <legend className="mb-2 w-full text-center text-sm font-medium">{text.rating}</legend>
        <div className="flex gap-2">
          {ratings.map((value) => (
            <label
              key={value}
              className="cursor-pointer rounded-full p-0.5 has-focus-visible:ring-2 has-focus-visible:ring-ring"
            >
              <input
                type="radio"
                name="rating"
                value={value}
                checked={rating === value}
                onChange={() => setRating(value)}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className={cn(
                  "block text-[2.75rem] leading-none",
                  value <= rating ? starFilledClass : starEmptyClass,
                )}
              >
                ★
              </span>
              <span className="sr-only">{text.star(value)}</span>
            </label>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">{text.ratingHint}</p>
        {submit.fieldErrors.rating ? (
          <p className="text-sm text-destructive">{submit.fieldErrors.rating}</p>
        ) : null}
      </fieldset>
      <TextareaField
        id="review-comment"
        label={text.reviewLabel}
        rows={5}
        maxLength={1000}
        placeholder={text.reviewPlaceholder}
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        error={submit.fieldErrors.comment}
      />
      <p className="text-xs text-muted-foreground">{text.finalNote}</p>
      {submit.error && Object.keys(submit.fieldErrors).length === 0 ? (
        <Alert variant="error">{submit.error}</Alert>
      ) : null}
      <div className="sticky bottom-0 -mx-5 border-t border-border bg-background px-5 pt-3 sm:-mx-6 sm:px-6">
        <Button type="submit" size="lg" className="w-full" disabled={submit.pending || rating === 0}>
          {text.submit}
        </Button>
      </div>
    </form>
  );
}

export function ReviewLauncher({ orderNumber, deadline }: { orderNumber: string; deadline: string | null }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">{text.prompt}</p>
        {deadline ? <p className="text-xs text-muted-foreground">{deadline}</p> : null}
        <Button
          size="lg"
          className="w-full sm:w-auto sm:self-start"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
        >
          <Star aria-hidden="true" className="size-4" />
          {text.open}
        </Button>
      </div>
      <Sheet open={open} onClose={close} title={text.title}>
        <ReviewForm orderNumber={orderNumber} onDone={close} />
      </Sheet>
    </>
  );
}
