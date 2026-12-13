"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useRef } from "react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { SelectField } from "@/components/ui/select-field";
import { adminCopy } from "@/lib/copy/admin";
import { cn } from "@/lib/utils";

export type AdminFilterOption = { value: string; label: string };

export type AdminFilterSelect = {
  name: string;
  label: string;
  value: string;
  options: ReadonlyArray<AdminFilterOption>;
};

export type AdminFilterSearch = { value: string; placeholder: string };

type AdminFiltersProps = {
  path: string;
  search?: AdminFilterSearch;
  selects: ReadonlyArray<AdminFilterSelect>;
};

export function AdminFilters(props: AdminFiltersProps) {
  const key = [props.search?.value ?? "", ...props.selects.map((select) => select.value)].join("|");
  return <FiltersForm key={key} {...props} />;
}

function FiltersForm({ path, search, selects }: AdminFiltersProps) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);

  function apply() {
    const element = form.current;
    if (!element) return;
    const params = new URLSearchParams();
    for (const [name, value] of new FormData(element)) {
      const text = typeof value === "string" ? value.trim() : "";
      if (text) params.set(name, text);
    }
    const query = params.toString();
    router.push(query ? `${path}?${query}` : path);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    apply();
  }

  const lone = selects.length === 1;
  return (
    <form
      ref={form}
      action={path}
      method="get"
      onSubmit={onSubmit}
      aria-label={adminCopy.common.filter}
      className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-background p-4 lg:flex lg:items-end"
    >
      {search ? (
        <div className="col-span-2 lg:min-w-0 lg:flex-1">
          <FormField
            id="admin-search"
            name="q"
            type="search"
            label={adminCopy.common.search}
            defaultValue={search.value}
            placeholder={search.placeholder}
          />
        </div>
      ) : null}
      {selects.map((select) => (
        <div key={select.name} className={cn("min-w-0 lg:w-44 lg:shrink-0", lone && "col-span-2")}>
          <SelectField
            id={`filter-${select.name}`}
            name={select.name}
            label={select.label}
            defaultValue={select.value}
            options={select.options}
            onChange={apply}
          />
        </div>
      ))}
      <Button type="submit" className="col-span-2 lg:shrink-0">
        {adminCopy.common.search}
      </Button>
    </form>
  );
}
