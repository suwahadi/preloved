"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TextareaField } from "@/components/ui/select-field";
import { starEmptyClass, starFilledClass } from "@/components/ui/star-rating";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";
import { cn } from "@/lib/utils";

const ratings = [1, 2, 3, 4, 5] as const;

export function ReviewForm({ orderNumber }: { orderNumber: string }) {
  const router = useRouter();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const submit = useAction(async () =>
    unwrap(
      api.orders[":orderNumber"].review.$post({
        param: { orderNumber },
        json: { rating, ...(comment.trim() ? { comment: comment.trim() } : {}) },
      }),
    ),
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await submit.run()) router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-lg border border-border p-4" noValidate>
      <h2 className="font-semibold">{copy.reviews.title}</h2>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1 text-sm font-medium">{copy.reviews.rating}</legend>
        <div className="flex gap-1">
          {ratings.map((value) => (
            <label key={value} className="cursor-pointer">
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
                className={cn("text-3xl leading-none", value <= rating ? starFilledClass : starEmptyClass)}
              >
                ★
              </span>
              <span className="sr-only">{copy.reviews.star(value)}</span>
            </label>
          ))}
        </div>
        {submit.fieldErrors.rating ? (
          <p className="text-sm text-destructive">{submit.fieldErrors.rating}</p>
        ) : null}
      </fieldset>
      <TextareaField
        id="review-comment"
        label={copy.reviews.comment}
        rows={3}
        maxLength={1000}
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        error={submit.fieldErrors.comment}
      />
      {submit.error && Object.keys(submit.fieldErrors).length === 0 ? (
        <Alert variant="error">{submit.error}</Alert>
      ) : null}
      <Button type="submit" className="self-start" disabled={submit.pending || rating === 0}>
        {copy.reviews.submit}
      </Button>
    </form>
  );
}
