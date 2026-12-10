import { digitsOnly, groupDigits } from "@/lib/number-input";
import { cn } from "@/lib/utils";
import { Input } from "./input";
import { Label } from "./label";

export function NumberField({
  id,
  label,
  value,
  onChange,
  prefix,
  suffix,
  error,
  hint,
  required,
  autoFocus,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (digits: string) => void;
  prefix?: string;
  suffix?: string;
  error?: string | undefined;
  hint?: string;
  required?: boolean;
  autoFocus?: boolean;
}) {
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ");
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        {prefix ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground"
          >
            {prefix}
          </span>
        ) : null}
        <Input
          id={id}
          inputMode="numeric"
          autoComplete="off"
          required={required}
          autoFocus={autoFocus}
          value={groupDigits(value)}
          onChange={(event) => onChange(digitsOnly(event.target.value))}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={cn("tabular-nums", prefix && "pl-10", suffix && "pr-16")}
        />
        {suffix ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground"
          >
            {suffix}
          </span>
        ) : null}
      </div>
      {hint && !error ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
