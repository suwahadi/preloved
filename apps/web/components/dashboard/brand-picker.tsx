"use client";

import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";

export type BrandChoice = { id: string; name: string };

export function BrandPicker({
  value,
  onChange,
  error,
}: {
  value: BrandChoice | null;
  onChange: (brand: BrandChoice) => void;
  error?: string | undefined;
}) {
  const inputId = useId();
  const listId = useId();
  const [term, setTerm] = useState(value?.name ?? "");
  const [results, setResults] = useState<BrandChoice[]>([]);
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [suggestError, setSuggestError] = useState<string | null>(null);
  const [suggesting, setSuggesting] = useState(false);

  useEffect(() => {
    const query = term.trim();
    if (!open || query.length < 1) {
      setResults([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      unwrap(api.brands.$get({ query: { q: query, limit: "10" } }))
        .then((body) => {
          if (active) setResults(body.data.map((brand) => ({ id: brand.id, name: brand.name })));
        })
        .catch(() => {
          if (active) setResults([]);
        });
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [term, open]);

  function choose(brand: BrandChoice) {
    onChange(brand);
    setTerm(brand.name);
    setOpen(false);
  }

  async function suggest() {
    const name = term.trim();
    if (name.length < 2) return;
    setSuggesting(true);
    setSuggestError(null);
    try {
      const body = await unwrap(api.brands.suggest.$post({ json: { name } }));
      choose({ id: body.data.id, name: body.data.name });
      setNotice(body.data.status === "active" ? null : copy.listingForm.brandSuggested);
    } catch (caught) {
      setSuggestError(caught instanceof Error ? caught.message : copy.common.unexpectedError);
    } finally {
      setSuggesting(false);
    }
  }

  const exact = results.some((brand) => brand.name.toLowerCase() === term.trim().toLowerCase());
  const errorText = error ?? suggestError ?? undefined;
  return (
    <div className="relative flex flex-col gap-1.5">
      <Label htmlFor={inputId}>{copy.listingForm.brand}</Label>
      <input
        id={inputId}
        role="combobox"
        aria-expanded={open && results.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-invalid={errorText ? true : undefined}
        autoComplete="off"
        placeholder={copy.listingForm.brandSearch}
        value={term}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setTerm(event.target.value);
          setOpen(true);
          setNotice(null);
        }}
        className="h-10 rounded-md border border-border bg-background px-3 text-sm"
      />
      {open && term.trim().length > 0 ? (
        <div className="absolute top-full z-20 mt-1 w-full rounded-md border border-border bg-background shadow-md">
          <ul id={listId} aria-label={copy.listingForm.brand} className="max-h-60 overflow-y-auto py-1">
            {results.map((brand) => (
              <li key={brand.id}>
                <button
                  type="button"
                  onClick={() => choose(brand)}
                  className={cn(
                    "w-full px-3 py-2 text-left text-sm hover:bg-muted",
                    value?.id === brand.id && "font-semibold",
                  )}
                >
                  {brand.name}
                </button>
              </li>
            ))}
          </ul>
          {exact ? null : (
            <div className="border-t border-border p-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={suggest}
                disabled={suggesting || term.trim().length < 2}
              >
                {copy.listingForm.brandSuggest}: “{term.trim()}”
              </Button>
            </div>
          )}
        </div>
      ) : null}
      {notice ? <p className="text-xs text-muted-foreground">{notice}</p> : null}
      {errorText ? <p className="text-sm text-destructive">{errorText}</p> : null}
    </div>
  );
}
