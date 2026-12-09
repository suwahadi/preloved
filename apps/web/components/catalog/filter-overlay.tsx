"use client";

import { formatRupiah } from "@preloved/shared";
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal, X } from "lucide-react";
import { type AnimationEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Facets } from "@/lib/api/catalog";
import { copy } from "@/lib/copy";
import { type ListingKey, type ListingQuery, listingHref, toggleValue } from "@/lib/listing-query";
import { cn } from "@/lib/utils";
import { useListingNavigation } from "./listing-navigation";

type Option = { value: string; label: string; hint?: string; hex?: string };
type MultiKey = "brand" | "gender" | "size" | "color" | "style" | "condition";
type SingleKey = "sort" | "category" | "province";
export type FilterScreen = MultiKey | SingleKey | "price";

type Section =
  | { key: MultiKey; kind: "multi"; title: string; options: Option[] }
  | { key: SingleKey; kind: "single"; title: string; options: Option[]; allLabel: string | null }
  | { key: "price"; kind: "price"; title: string };

const SEARCH_THRESHOLD = 10;
const titles = copy.catalog.facetTitles;
const text = copy.catalog.filterOverlay;

function plain(options: { value: string; label: string; hex?: string }[]): Option[] {
  return options.map(({ value, label, hex }) => (hex ? { value, label, hex } : { value, label }));
}

export function filterSections(
  facets: Facets | null,
  fixed: readonly ListingKey[],
  sorts: readonly string[],
): Section[][] {
  const sortSection: Section = {
    key: "sort",
    kind: "single",
    title: copy.catalog.sortLabel,
    allLabel: null,
    options: sorts.map((sort) => ({ value: sort, label: copy.catalog.sorts[sort] ?? sort })),
  };
  const price: Section = { key: "price", kind: "price", title: titles.price };
  if (!facets) return [[sortSection], [price]];
  const parents = new Map(facets.categories.map((option) => [option.value, option.label]));
  const categories: Option[] = facets.categories
    .filter((option) => option.parent !== null)
    .map((option) => {
      const hint = option.parent ? parents.get(option.parent) : undefined;
      return hint
        ? { value: option.value, label: option.label, hint }
        : { value: option.value, label: option.label };
    });
  const multi = (key: MultiKey, options: Facets["brands"]): Section => ({
    key,
    kind: "multi",
    title: titles[key],
    options: plain(options),
  });
  const groups: Section[][] = [
    [sortSection],
    [
      {
        key: "category",
        kind: "single",
        title: titles.category,
        allLabel: text.all,
        options: categories,
      },
      multi("size", facets.sizes),
    ],
    [
      multi("brand", facets.brands),
      multi("gender", facets.genders),
      multi("color", facets.colors),
      multi("style", facets.styles),
      multi("condition", facets.conditions),
      {
        key: "province",
        kind: "single",
        title: titles.province,
        allLabel: copy.catalog.allProvinces,
        options: plain(facets.provinces),
      },
      price,
    ],
  ];
  return groups
    .map((group) =>
      group.filter((section) => {
        if (section.key !== "sort" && section.key !== "price" && fixed.includes(section.key)) return false;
        return section.kind === "price" || section.options.length > 0;
      }),
    )
    .filter((group) => group.length > 0);
}

function splitValues(value: string | undefined): string[] {
  return (value ?? "").split(",").filter(Boolean);
}

function withValue(query: ListingQuery, key: ListingKey, value: string | null): ListingQuery {
  const next = { ...query };
  if (value === null || value === "") delete next[key];
  else next[key] = value;
  return next;
}

function rupiah(value: string | undefined): string | null {
  const amount = Number(value);
  return value && Number.isFinite(amount) ? formatRupiah(amount) : null;
}

export function sectionSummary(section: Section, draft: ListingQuery, defaultSort: string): string | null {
  if (section.kind === "price") {
    const min = rupiah(draft.min_price);
    const max = rupiah(draft.max_price);
    if (min && max) return `${min} – ${max}`;
    if (min) return text.priceFrom(min);
    if (max) return text.priceUpTo(max);
    return null;
  }
  const labelOf = (value: string) => section.options.find((option) => option.value === value)?.label ?? value;
  if (section.kind === "single") {
    const value = section.key === "sort" ? (draft.sort ?? defaultSort) : draft[section.key];
    return value ? labelOf(value) : null;
  }
  const labels = splitValues(draft[section.key]).map(labelOf);
  return labels.length > 0 ? labels.join(", ") : null;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function OverlayHeader({
  id,
  title,
  leading,
  onReset,
}: {
  id: string;
  title: string;
  leading: ReactNode;
  onReset: () => void;
}) {
  return (
    <div className="grid h-14 shrink-0 grid-cols-[4.5rem_1fr_4.5rem] items-center border-b border-border bg-background px-2">
      {leading}
      <h2 id={id} className="truncate text-center text-base font-semibold">
        {title}
      </h2>
      <button
        type="button"
        onClick={onReset}
        className="h-11 justify-self-end rounded-md px-3 text-sm font-medium hover:bg-muted"
      >
        {text.reset}
      </button>
    </div>
  );
}

const iconButton = "flex size-11 items-center justify-center rounded-full hover:bg-muted";

function OptionSearch({
  title,
  term,
  onTerm,
}: {
  title: string;
  term: string;
  onTerm: (term: string) => void;
}) {
  return (
    <div className="shrink-0 bg-background px-4 pb-2 pt-3">
      <label className="flex h-11 items-center gap-2 rounded-full bg-muted px-4">
        <Search aria-hidden="true" className="size-4 text-muted-foreground" />
        <input
          type="search"
          value={term}
          onChange={(event) => onTerm(event.target.value)}
          placeholder={text.searchIn(title)}
          aria-label={text.searchIn(title)}
          className="h-full w-full bg-transparent text-base outline-none placeholder:text-muted-foreground"
        />
      </label>
    </div>
  );
}

const rowClass = "flex min-h-14 cursor-pointer items-center gap-3 px-4 py-3 text-base";

function DetailBody({
  section,
  draft,
  defaultSort,
  onDraft,
  onPicked,
}: {
  section: Section;
  draft: ListingQuery;
  defaultSort: string;
  onDraft: (draft: ListingQuery) => void;
  onPicked: () => void;
}) {
  const [term, setTerm] = useState("");
  const groupName = useId();
  if (section.kind === "price") {
    const field = (key: "min_price" | "max_price", label: string) => (
      <label className="flex flex-col gap-1.5 text-sm text-muted-foreground">
        {label}
        <span className="flex h-12 items-center gap-2 rounded-md border border-border bg-background px-3 text-base text-foreground focus-within:border-primary">
          <span aria-hidden="true" className="text-muted-foreground">
            Rp
          </span>
          <input
            type="number"
            min={0}
            step={1000}
            inputMode="numeric"
            value={draft[key] ?? ""}
            onChange={(event) => onDraft(withValue(draft, key, event.target.value.trim()))}
            className="h-full w-full bg-transparent outline-none"
          />
        </span>
      </label>
    );
    return (
      <div className="grid grid-cols-2 gap-3 p-4">
        {field("min_price", copy.catalog.minPrice)}
        {field("max_price", copy.catalog.maxPrice)}
      </div>
    );
  }
  const needle = term.trim().toLowerCase();
  const options = needle
    ? section.options.filter((option) => option.label.toLowerCase().includes(needle))
    : section.options;
  const searchable = section.options.length > SEARCH_THRESHOLD;
  const label = (option: Option) => (
    <span className="flex min-w-0 flex-1 items-center gap-3">
      {option.hex ? (
        <span
          aria-hidden="true"
          className="size-5 shrink-0 rounded-full border border-border"
          style={{ backgroundColor: option.hex }}
        />
      ) : null}
      <span className="min-w-0">
        <span className="block truncate">{option.label}</span>
        {option.hint ? (
          <span className="block truncate text-sm text-muted-foreground">{option.hint}</span>
        ) : null}
      </span>
    </span>
  );
  let list: ReactNode;
  if (section.kind === "multi") {
    const selected = new Set(splitValues(draft[section.key]));
    list = options.map((option) => (
      <li key={option.value}>
        <label className={rowClass}>
          {label(option)}
          <input
            type="checkbox"
            checked={selected.has(option.value)}
            onChange={() =>
              onDraft(withValue(draft, section.key, toggleValue(draft[section.key], option.value)))
            }
            className="size-6 shrink-0 accent-primary"
          />
        </label>
      </li>
    ));
  } else {
    const current = section.key === "sort" ? (draft.sort ?? defaultSort) : (draft[section.key] ?? "");
    const pick = (value: string) => {
      const stored = section.key === "sort" && value === defaultSort ? null : value;
      onDraft(withValue(draft, section.key, stored));
    };
    const choices: Option[] =
      section.allLabel && !needle ? [{ value: "", label: section.allLabel }, ...options] : options;
    list = choices.map((option) => (
      <li key={option.value || "all"}>
        <label
          className={rowClass}
          onClick={(event) => {
            if (event.detail > 0) onPicked();
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            pick(option.value);
            onPicked();
          }}
        >
          {label(option)}
          <input
            type="radio"
            name={groupName}
            checked={current === option.value}
            onChange={() => pick(option.value)}
            className="size-6 shrink-0 accent-primary"
          />
        </label>
      </li>
    ));
  }
  return (
    <>
      {searchable ? <OptionSearch title={section.title} term={term} onTerm={setTerm} /> : null}
      <div className="flex-1 overflow-y-auto overscroll-contain">
        {options.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">{text.noMatch}</p>
        ) : null}
        <ul className="divide-y divide-border">{list}</ul>
      </div>
    </>
  );
}

export function FilterOverlay({
  path,
  query,
  facets,
  fixed,
  sorts,
  defaultSort,
  activeCount,
}: {
  path: string;
  query: ListingQuery;
  facets: Facets | null;
  fixed: readonly ListingKey[];
  sorts: readonly string[];
  defaultSort: string;
  activeCount: number;
}) {
  const { navigate } = useListingNavigation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const detailBackRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [draft, setDraft] = useState<ListingQuery>(query);
  const [screen, setScreen] = useState<FilterScreen | null>(null);
  const [shown, setShown] = useState<FilterScreen | null>(null);
  const mainTitleId = useId();
  const detailTitleId = useId();
  const groups = filterSections(facets, fixed, sorts);
  const detail = groups.flat().find((section) => section.key === shown) ?? null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !open) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    if (!dialog.open) dialog.showModal();
    return () => {
      root.style.overflow = previous;
      if (dialog.open) dialog.close();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (screen) {
      detailBackRef.current?.focus({ preventScroll: true });
      return;
    }
    if (!shown) return;
    dialogRef.current
      ?.querySelector<HTMLButtonElement>(`[data-filter-row="${shown}"]`)
      ?.focus({ preventScroll: true });
  }, [open, screen, shown]);

  function openOverlay() {
    setDraft(query);
    setScreen(null);
    setShown(null);
    setClosing(false);
    setOpen(true);
  }

  function closeOverlay() {
    if (prefersReducedMotion()) setOpen(false);
    else setClosing(true);
  }

  function onAnimationEnd(event: AnimationEvent<HTMLDialogElement>) {
    if (event.target !== event.currentTarget || !closing) return;
    setClosing(false);
    setOpen(false);
  }

  function showScreen(key: FilterScreen) {
    setShown(key);
    setScreen(key);
  }

  function apply() {
    closeOverlay();
    navigate(listingHref(path, draft, {}));
  }

  function resetAll() {
    setDraft(query.q ? { q: query.q } : {});
  }

  function resetSection(section: Section) {
    if (section.kind === "price") {
      setDraft((current) => withValue(withValue(current, "min_price", null), "max_price", null));
      return;
    }
    setDraft((current) => withValue(current, section.key, null));
  }

  const slide = "transition-transform duration-250 ease-out motion-reduce:transition-none";

  return (
    <>
      <Button variant="outline" size="sm" className="lg:hidden" aria-haspopup="dialog" onClick={openOverlay}>
        <SlidersHorizontal aria-hidden="true" className="size-4" />
        {copy.catalog.filters}
        {activeCount > 0 ? ` (${activeCount})` : ""}
      </Button>
      <dialog
        ref={dialogRef}
        aria-labelledby={mainTitleId}
        onCancel={(event) => {
          event.preventDefault();
          if (screen) setScreen(null);
          else closeOverlay();
        }}
        onAnimationEnd={onAnimationEnd}
        className={cn(
          "m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-background p-0 text-foreground backdrop:bg-black/40 motion-reduce:animate-none lg:hidden",
          closing ? "animate-sheet-out" : "animate-sheet-in",
        )}
      >
        {open ? (
          <div className="flex h-full flex-col">
            <div className="relative flex-1 overflow-hidden">
              <section
                aria-labelledby={mainTitleId}
                inert={screen !== null}
                className={cn(
                  "absolute inset-0 flex flex-col",
                  slide,
                  screen ? "-translate-x-1/4" : "translate-x-0",
                )}
              >
                <OverlayHeader
                  id={mainTitleId}
                  title={copy.catalog.filters}
                  onReset={resetAll}
                  leading={
                    <button
                      type="button"
                      onClick={closeOverlay}
                      aria-label={text.close}
                      className={iconButton}
                    >
                      <X aria-hidden="true" className="size-6" />
                    </button>
                  }
                />
                <div className="flex flex-1 flex-col gap-3 overflow-y-auto overscroll-contain bg-muted">
                  {groups.map((group) => (
                    <ul key={group[0]?.key} className="divide-y divide-border bg-background">
                      {group.map((section) => {
                        const summary = sectionSummary(section, draft, defaultSort);
                        return (
                          <li key={section.key}>
                            <button
                              type="button"
                              data-filter-row={section.key}
                              onClick={() => showScreen(section.key)}
                              className="flex min-h-14 w-full items-center justify-between gap-4 px-4 py-3 text-left text-base hover:bg-muted/60"
                            >
                              <span className="shrink-0 font-medium">{section.title}</span>
                              <span className="flex min-w-0 items-center gap-1">
                                <span
                                  className={cn(
                                    "truncate",
                                    summary ? "text-foreground" : "text-muted-foreground",
                                  )}
                                >
                                  {summary ?? text.all}
                                </span>
                                <ChevronRight
                                  aria-hidden="true"
                                  className="size-5 shrink-0 text-muted-foreground"
                                />
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ))}
                </div>
              </section>
              <section
                aria-labelledby={detailTitleId}
                inert={screen === null}
                className={cn(
                  "absolute inset-0 flex flex-col bg-background",
                  slide,
                  screen ? "translate-x-0" : "translate-x-full",
                )}
              >
                {detail ? (
                  <>
                    <OverlayHeader
                      id={detailTitleId}
                      title={detail.title}
                      onReset={() => resetSection(detail)}
                      leading={
                        <button
                          ref={detailBackRef}
                          type="button"
                          onClick={() => setScreen(null)}
                          aria-label={text.back}
                          className={iconButton}
                        >
                          <ChevronLeft aria-hidden="true" className="size-6" />
                        </button>
                      }
                    />
                    <DetailBody
                      key={detail.key}
                      section={detail}
                      draft={draft}
                      defaultSort={defaultSort}
                      onDraft={setDraft}
                      onPicked={() => setScreen(null)}
                    />
                  </>
                ) : null}
              </section>
            </div>
            <div className="shrink-0 border-t border-border bg-background px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
              <Button onClick={apply} className="h-12 w-full rounded-full text-base font-semibold">
                {text.showItems}
              </Button>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
