const grouped = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

const MAX_DIGITS = 12;

export function digitsOnly(value: string): string {
  return value
    .replace(/\D/g, "")
    .replace(/^0+(?=\d)/, "")
    .slice(0, MAX_DIGITS);
}

export function groupDigits(value: string): string {
  const digits = digitsOnly(value);
  return digits ? grouped.format(Number(digits)) : "";
}
