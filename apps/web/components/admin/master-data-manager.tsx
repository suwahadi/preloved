"use client";

import { CornerDownRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { CategoryImageField, CategoryThumb } from "@/components/admin/category-image-field";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { FormField } from "@/components/ui/form-field";
import { SelectField } from "@/components/ui/select-field";
import { StatusBadge as StatusPill } from "@/components/ui/status-badge";
import { api } from "@/lib/api/client";
import { expectOk, unwrap } from "@/lib/api/errors";
import { refreshCategoryCache } from "@/lib/cache-actions";
import { adminCopy } from "@/lib/copy/admin";
import { useAction } from "@/lib/hooks/use-action";

export type MasterKind = "categories" | "styles" | "sizes" | "colors";
export type MasterValues = Record<string, string | boolean>;

export type MasterField = {
  name: string;
  label: string;
  type: "text" | "number" | "checkbox" | "select" | "color";
  options?: ReadonlyArray<{ value: string; label: string }>;
  createOnly?: boolean;
  hint?: string;
};

export type MasterItem = {
  id: string;
  title: string;
  subtitle: string;
  productCount: number;
  values: MasterValues;
  swatch?: string;
  image?: { url: string | null };
  nested?: boolean;
  active?: boolean;
};

function text(values: MasterValues, name: string): string {
  const value = values[name];
  return typeof value === "string" ? value.trim() : "";
}

function flag(values: MasterValues, name: string): boolean {
  return values[name] === true;
}

function int(values: MasterValues, name: string): number {
  const parsed = Number(text(values, name));
  return Number.isInteger(parsed) ? parsed : 0;
}

function optionalSlug(values: MasterValues): { slug?: string } {
  const slug = text(values, "slug");
  return slug ? { slug } : {};
}

function optionalReason(reason: string): { reason?: string } {
  return reason ? { reason } : {};
}

type SizeGroup = "clothing" | "bottoms" | "shoes" | "one_size";

function sizeGroup(values: MasterValues): SizeGroup | null {
  const value = text(values, "size_group");
  return value === "clothing" || value === "bottoms" || value === "shoes" || value === "one_size"
    ? value
    : null;
}

async function save(
  kind: MasterKind,
  id: string | null,
  values: MasterValues,
  reason: string,
): Promise<unknown> {
  const common = {
    ...optionalSlug(values),
    sort_order: int(values, "sort_order"),
    ...optionalReason(reason),
  };
  switch (kind) {
    case "categories": {
      const body = {
        ...common,
        name: text(values, "name"),
        size_group: sizeGroup(values),
        is_active: flag(values, "is_active"),
      };
      return id
        ? unwrap(api.admin.categories[":id"].$patch({ param: { id }, json: body }))
        : unwrap(
            api.admin.categories.$post({ json: { ...body, parent_id: text(values, "parent_id") || null } }),
          );
    }
    case "styles": {
      const body = { ...common, name: text(values, "name"), is_active: flag(values, "is_active") };
      return id
        ? unwrap(api.admin.styles[":id"].$patch({ param: { id }, json: body }))
        : unwrap(api.admin.styles.$post({ json: body }));
    }
    case "sizes": {
      const body = { ...common, label: text(values, "label") };
      if (id) return unwrap(api.admin.sizes[":id"].$patch({ param: { id }, json: body }));
      return unwrap(
        api.admin.sizes.$post({ json: { ...body, size_group: sizeGroup(values) ?? "clothing" } }),
      );
    }
    case "colors": {
      const body = { ...common, name: text(values, "name"), hex: text(values, "hex").toUpperCase() };
      return id
        ? unwrap(api.admin.colors[":id"].$patch({ param: { id }, json: body }))
        : unwrap(api.admin.colors.$post({ json: body }));
    }
  }
}

async function remove(kind: MasterKind, id: string, reason: string): Promise<true> {
  const args = { param: { id }, query: optionalReason(reason) };
  switch (kind) {
    case "categories":
      return expectOk(api.admin.categories[":id"].$delete(args));
    case "styles":
      return expectOk(api.admin.styles[":id"].$delete(args));
    case "sizes":
      return expectOk(api.admin.sizes[":id"].$delete(args));
    case "colors":
      return expectOk(api.admin.colors[":id"].$delete(args));
  }
}

function MasterForm({
  kind,
  fields,
  item,
  initial,
  onDone,
}: {
  kind: MasterKind;
  fields: ReadonlyArray<MasterField>;
  item: MasterItem | null;
  initial: MasterValues;
  onDone: () => void;
}) {
  const router = useRouter();
  const [values, setValues] = useState<MasterValues>(item?.values ?? initial);
  const [reason, setReason] = useState("");
  const confirm = useConfirm();
  const confirmations = adminCopy.confirmations;
  const submit = useAction(async () => save(kind, item?.id ?? null, values, reason.trim()), {
    successToast: confirmations.masterSave.done,
  });
  const destroy = useAction(async () => (item ? remove(kind, item.id, reason.trim()) : true), {
    successToast: confirmations.masterDelete.done,
  });
  const visible = fields.filter((field) => !(item && field.createOnly));
  const prefix = `${kind}-${item?.id ?? "new"}`;

  function set(name: string, value: string | boolean) {
    setValues((current) => ({ ...current, [name]: value }));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await submit.run()) {
      await afterChange();
    }
  }

  async function afterChange() {
    if (kind === "categories") await refreshCategoryCache();
    onDone();
    router.refresh();
  }

  async function onDelete() {
    const confirmed = await confirm({
      title: confirmations.masterDelete.title,
      description: confirmations.masterDelete.body,
      confirmLabel: adminCopy.common.delete,
      tone: "danger",
      ...(item ? { details: [{ label: adminCopy.common.name, value: item.title }] } : {}),
    });
    if (!confirmed) return;
    if (await destroy.run()) {
      await afterChange();
    }
  }

  const error = submit.error ?? destroy.error;
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-lg border border-border p-4" noValidate>
      <div className="grid gap-3 sm:grid-cols-2">
        {visible.map((field) => {
          const id = `${prefix}-${field.name}`;
          const fieldError = submit.fieldErrors[field.name];
          if (field.type === "checkbox") {
            return (
              <Checkbox
                key={field.name}
                id={id}
                label={field.label}
                checked={flag(values, field.name)}
                onChange={(event) => set(field.name, event.target.checked)}
              />
            );
          }
          if (field.type === "select") {
            return (
              <SelectField
                key={field.name}
                id={id}
                label={field.label}
                value={text(values, field.name)}
                onChange={(event) => set(field.name, event.target.value)}
                options={field.options ?? []}
                error={fieldError}
              />
            );
          }
          return (
            <FormField
              key={field.name}
              id={id}
              label={field.label}
              type={field.type === "number" ? "number" : "text"}
              inputMode={field.type === "number" ? "numeric" : undefined}
              placeholder={field.type === "color" ? "#RRGGBB" : undefined}
              value={typeof values[field.name] === "string" ? String(values[field.name]) : ""}
              onChange={(event) => set(field.name, event.target.value)}
              error={fieldError}
              {...(field.hint ? { hint: field.hint } : {})}
            />
          );
        })}
      </div>
      <FormField
        id={`${prefix}-reason`}
        label={adminCopy.common.reasonOptional}
        value={reason}
        maxLength={1000}
        onChange={(event) => setReason(event.target.value)}
        error={submit.fieldErrors.reason}
      />
      {error ? <Alert variant="error">{error}</Alert> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={submit.pending}>
          {adminCopy.common.save}
        </Button>
        {item ? (
          <Button
            type="button"
            size="sm"
            variant="destructive-outline"
            disabled={destroy.pending || item.productCount > 0}
            title={item.productCount > 0 ? adminCopy.master.inUseHint : undefined}
            onClick={onDelete}
          >
            {adminCopy.common.delete}
          </Button>
        ) : null}
        <Button type="button" size="sm" variant="ghost" onClick={onDone}>
          {adminCopy.common.cancel}
        </Button>
      </div>
    </form>
  );
}

export function MasterDataManager({
  kind,
  fields,
  items,
  initial,
}: {
  kind: MasterKind;
  fields: ReadonlyArray<MasterField>;
  items: ReadonlyArray<MasterItem>;
  initial: MasterValues;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{adminCopy.master.inUseHint}</p>
      {editing === "new" ? (
        <MasterForm
          kind={kind}
          fields={fields}
          item={null}
          initial={initial}
          onDone={() => setEditing(null)}
        />
      ) : (
        <Button className="w-full sm:w-auto sm:self-start" onClick={() => setEditing("new")}>
          {adminCopy.common.create}
        </Button>
      )}
      <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
        {items.map((item) => (
          <li key={item.id} className="flex flex-col gap-3 p-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                {item.swatch ? (
                  <span
                    aria-hidden="true"
                    className="size-6 shrink-0 rounded-full border border-border"
                    style={{ backgroundColor: item.swatch }}
                  />
                ) : null}
                {item.image ? (
                  <CategoryThumb
                    url={item.image.url}
                    name={item.title}
                    className="aspect-[4/3] w-14 shrink-0 rounded-md"
                  />
                ) : null}
                {item.nested ? (
                  <span
                    aria-hidden="true"
                    className="flex w-14 shrink-0 justify-end pr-1 text-muted-foreground"
                  >
                    <CornerDownRight className="size-4" strokeWidth={1.75} />
                  </span>
                ) : null}
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium [overflow-wrap:anywhere]">
                    <span>{item.title}</span>
                    {item.active === undefined ? null : (
                      <StatusPill tone={item.active ? "success" : "neutral"}>
                        {item.active ? adminCopy.common.active : adminCopy.common.inactive}
                      </StatusPill>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {[item.subtitle, `${adminCopy.common.products}: ${item.productCount}`]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
              </div>
              {editing === item.id ? null : (
                <Button size="sm" variant="outline" className="shrink-0" onClick={() => setEditing(item.id)}>
                  {adminCopy.common.edit}
                </Button>
              )}
            </div>
            {editing === item.id ? (
              <MasterForm
                kind={kind}
                fields={fields}
                item={item}
                initial={initial}
                onDone={() => setEditing(null)}
              />
            ) : null}
            {editing === item.id && item.image ? (
              <CategoryImageField categoryId={item.id} name={item.title} initialUrl={item.image.url} />
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
