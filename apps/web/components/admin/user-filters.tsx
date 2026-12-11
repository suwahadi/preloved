"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useRef } from "react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { SelectField } from "@/components/ui/select-field";
import { adminCopy } from "@/lib/copy/admin";

type Option = { value: string; label: string };

const PATH = "/admin/users";

export function UserFilters({
  q,
  status,
  role,
  statusOptions,
  roleOptions,
}: {
  q: string;
  status: string;
  role: string;
  statusOptions: ReadonlyArray<Option>;
  roleOptions: ReadonlyArray<Option>;
}) {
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
    router.push(query ? `${PATH}?${query}` : PATH);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    apply();
  }

  const all = { value: "", label: adminCopy.common.all };
  return (
    <form
      ref={form}
      action={PATH}
      method="get"
      onSubmit={onSubmit}
      aria-label={adminCopy.common.filter}
      className="grid grid-cols-2 gap-3 rounded-lg border border-border p-4 lg:grid-cols-[minmax(0,1fr)_11rem_11rem_auto] lg:items-end"
    >
      <div className="col-span-2 lg:col-span-1">
        <FormField
          id="admin-search"
          name="q"
          type="search"
          label={adminCopy.common.search}
          defaultValue={q}
          placeholder={adminCopy.users.searchHint}
        />
      </div>
      <SelectField
        id="filter-status"
        name="status"
        label={adminCopy.common.status}
        defaultValue={status}
        options={[all, ...statusOptions]}
        onChange={apply}
      />
      <SelectField
        id="filter-role"
        name="role"
        label={adminCopy.common.role}
        defaultValue={role}
        options={[all, ...roleOptions]}
        onChange={apply}
      />
      <Button type="submit" className="col-span-2 lg:col-span-1">
        {adminCopy.common.search}
      </Button>
    </form>
  );
}
