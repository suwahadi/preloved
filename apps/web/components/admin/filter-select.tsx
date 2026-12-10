"use client";

import { useRouter } from "next/navigation";
import { SelectField } from "@/components/ui/select-field";

export function FilterSelect({
  id,
  label,
  options,
  selected,
  className,
}: {
  id: string;
  label: string;
  options: ReadonlyArray<{ href: string; label: string }>;
  selected: string;
  className?: string;
}) {
  const router = useRouter();
  return (
    <div className={className}>
      <SelectField
        id={id}
        label={label}
        value={selected}
        options={options.map((option) => ({ value: option.href, label: option.label }))}
        onChange={(event) => router.push(event.target.value)}
      />
    </div>
  );
}
