"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { EmptyNote } from "@/components/ui/empty-note";
import { FormField } from "@/components/ui/form-field";
import { SelectField, TextareaField } from "@/components/ui/select-field";
import { StatusBadge } from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";
import type { Address, Province } from "@/lib/api/account";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";

type City = { code: string; display_name: string };

type Draft = {
  label: string;
  recipient_name: string;
  phone: string;
  province_code: string;
  city_code: string;
  district: string;
  postal_code: string;
  full_address: string;
  is_default_shipping: boolean;
  is_default_origin: boolean;
};

const emptyDraft: Draft = {
  label: "",
  recipient_name: "",
  phone: "",
  province_code: "",
  city_code: "",
  district: "",
  postal_code: "",
  full_address: "",
  is_default_shipping: false,
  is_default_origin: false,
};

function toDraft(address: Address): Draft {
  return {
    label: address.label,
    recipient_name: address.recipient_name,
    phone: address.phone,
    province_code: address.province.code,
    city_code: address.city.code,
    district: address.district,
    postal_code: address.postal_code,
    full_address: address.full_address,
    is_default_shipping: address.is_default_shipping,
    is_default_origin: address.is_default_origin,
  };
}

function useCities(provinceCode: string): City[] {
  const [cities, setCities] = useState<City[]>([]);
  useEffect(() => {
    if (!provinceCode) {
      setCities([]);
      return;
    }
    let active = true;
    unwrap(api.locations.provinces[":code"].cities.$get({ param: { code: provinceCode } }))
      .then((body) => {
        if (active) setCities(body.data);
      })
      .catch(() => {
        if (active) setCities([]);
      });
    return () => {
      active = false;
    };
  }, [provinceCode]);
  return cities;
}

function AddressForm({
  initial,
  editingId,
  provinces,
  onDone,
  onCancel,
}: {
  initial: Draft;
  editingId: string | null;
  provinces: Province[];
  onDone: () => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(initial);
  const cities = useCities(draft.province_code);
  const save = useAction(async () => {
    if (editingId) {
      const { is_default_shipping, is_default_origin, ...fields } = draft;
      return unwrap(
        api.users.me.addresses[":id"].$patch({
          param: { id: editingId },
          json: {
            ...fields,
            ...(is_default_shipping && !initial.is_default_shipping ? { is_default_shipping } : {}),
            ...(is_default_origin && !initial.is_default_origin ? { is_default_origin } : {}),
          },
        }),
      );
    }
    return unwrap(api.users.me.addresses.$post({ json: draft }));
  });

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await save.run()) onDone();
  }

  const errors = save.fieldErrors;
  const hasFieldError = Object.keys(errors).length > 0;
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4 rounded-lg border border-border p-4" noValidate>
      {save.error && !hasFieldError ? <Alert variant="error">{save.error}</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="address-label"
          label={copy.addresses.label}
          value={draft.label}
          maxLength={40}
          onChange={(event) => set("label", event.target.value)}
          error={errors.label}
        />
        <FormField
          id="address-recipient"
          label={copy.addresses.recipient}
          autoComplete="name"
          value={draft.recipient_name}
          onChange={(event) => set("recipient_name", event.target.value)}
          error={errors.recipient_name}
        />
        <FormField
          id="address-phone"
          label={copy.addresses.phone}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={draft.phone}
          onChange={(event) => set("phone", event.target.value)}
          error={errors.phone}
        />
        <SelectField
          id="address-province"
          label={copy.addresses.province}
          placeholder={copy.addresses.chooseProvince}
          value={draft.province_code}
          options={provinces.map((province) => ({ value: province.code, label: province.name }))}
          onChange={(event) =>
            setDraft((current) => ({ ...current, province_code: event.target.value, city_code: "" }))
          }
          error={errors.province_code}
        />
        <SelectField
          id="address-city"
          label={copy.addresses.city}
          placeholder={copy.addresses.chooseCity}
          value={draft.city_code}
          disabled={!draft.province_code}
          options={cities.map((city) => ({ value: city.code, label: city.display_name }))}
          onChange={(event) => set("city_code", event.target.value)}
          error={errors.city_code}
        />
        <FormField
          id="address-district"
          label={copy.addresses.district}
          value={draft.district}
          onChange={(event) => set("district", event.target.value)}
          error={errors.district}
        />
        <FormField
          id="address-postal"
          label={copy.addresses.postalCode}
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={5}
          value={draft.postal_code}
          onChange={(event) => set("postal_code", event.target.value)}
          error={errors.postal_code}
        />
      </div>
      <TextareaField
        id="address-full"
        label={copy.addresses.fullAddress}
        rows={3}
        maxLength={500}
        autoComplete="street-address"
        value={draft.full_address}
        onChange={(event) => set("full_address", event.target.value)}
        error={errors.full_address}
      />
      {initial.is_default_shipping ? null : (
        <Checkbox
          id="address-default-shipping"
          label={copy.addresses.makeDefaultShipping}
          checked={draft.is_default_shipping}
          onChange={(event) => set("is_default_shipping", event.target.checked)}
        />
      )}
      {initial.is_default_origin ? null : (
        <Checkbox
          id="address-default-origin"
          label={copy.addresses.makeDefaultOrigin}
          checked={draft.is_default_origin}
          onChange={(event) => set("is_default_origin", event.target.checked)}
        />
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={save.pending}>
          {save.pending ? copy.common.saving : copy.common.save}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          {copy.common.cancel}
        </Button>
      </div>
    </form>
  );
}

export function AddressManager({ addresses, provinces }: { addresses: Address[]; provinces: Province[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | "new" | null>(addresses.length === 0 ? "new" : null);
  const confirm = useConfirm();
  const toast = useToast();
  const dialogs = copy.dialogs;
  const mutate = useAction(async (action: () => Promise<unknown>) => action(), { errorToast: true });

  function finish() {
    setEditing(null);
    toast.success(copy.addresses.saved);
    router.refresh();
  }

  async function makeDefault(id: string, field: "is_default_shipping" | "is_default_origin") {
    const result = await mutate.run(() =>
      unwrap(api.users.me.addresses[":id"].$patch({ param: { id }, json: { [field]: true } })),
    );
    if (result) {
      toast.success(dialogs.defaultAddress.done);
      router.refresh();
    }
  }

  async function remove(address: Address) {
    const confirmed = await confirm({
      title: dialogs.removeAddress.title,
      description: dialogs.removeAddress.body,
      confirmLabel: dialogs.removeAddress.action,
      tone: "danger",
      details: [{ label: address.label, value: `${address.recipient_name} · ${address.city.display_name}` }],
    });
    if (!confirmed) return;
    const result = await mutate.run(() =>
      unwrap(api.users.me.addresses[":id"].$delete({ param: { id: address.id } })),
    );
    if (result) {
      toast.success(dialogs.removeAddress.done);
      router.refresh();
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {addresses.length === 0 && editing !== "new" ? <EmptyNote>{copy.addresses.empty}</EmptyNote> : null}
      <ul className="flex flex-col gap-3">
        {addresses.map((address) =>
          editing === address.id ? (
            <li key={address.id}>
              <AddressForm
                initial={toDraft(address)}
                editingId={address.id}
                provinces={provinces}
                onDone={finish}
                onCancel={() => setEditing(null)}
              />
            </li>
          ) : (
            <li key={address.id} className="rounded-lg border border-border p-4 text-sm">
              <p className="font-semibold">{address.label}</p>
              {address.is_default_shipping || address.is_default_origin ? (
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {address.is_default_shipping ? (
                    <StatusBadge tone="info">{copy.addresses.defaultShipping}</StatusBadge>
                  ) : null}
                  {address.is_default_origin ? (
                    <StatusBadge tone="info">{copy.addresses.defaultOrigin}</StatusBadge>
                  ) : null}
                </div>
              ) : null}
              <p className="mt-2">
                {address.recipient_name} · {address.phone}
              </p>
              <p className="text-muted-foreground">
                {address.full_address}, {address.district}, {address.city.display_name},{" "}
                {address.province.name} {address.postal_code}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => setEditing(address.id)}>
                  {copy.addresses.edit}
                </Button>
                {address.is_default_shipping ? null : (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={mutate.pending}
                    onClick={() => makeDefault(address.id, "is_default_shipping")}
                  >
                    {copy.addresses.makeDefaultShipping}
                  </Button>
                )}
                {address.is_default_origin ? null : (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={mutate.pending}
                    onClick={() => makeDefault(address.id, "is_default_origin")}
                  >
                    {copy.addresses.makeDefaultOrigin}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className="text-destructive hover:text-destructive"
                  disabled={mutate.pending}
                  onClick={() => remove(address)}
                >
                  {copy.addresses.remove}
                </Button>
              </div>
            </li>
          ),
        )}
      </ul>
      {editing === "new" ? (
        <AddressForm
          initial={emptyDraft}
          editingId={null}
          provinces={provinces}
          onDone={finish}
          onCancel={() => setEditing(null)}
        />
      ) : addresses.length < 20 ? (
        <div>
          <Button variant="outline" onClick={() => setEditing("new")}>
            {copy.addresses.add}
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{copy.addresses.limit}</p>
      )}
    </div>
  );
}
