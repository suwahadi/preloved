import { WIB_TIME_ZONE } from "./time";

const rupiahFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export function formatRupiah(amount: number): string {
  return rupiahFormatter
    .format(amount)
    .replace(/^Rp\s+/u, "Rp")
    .replace(/^-Rp\s+/u, "-Rp");
}

const dateFormatter = new Intl.DateTimeFormat("id-ID", { timeZone: WIB_TIME_ZONE, dateStyle: "long" });
const dateTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: WIB_TIME_ZONE,
  dateStyle: "long",
  timeStyle: "short",
});

export function formatDateWib(input: Date | string): string {
  return dateFormatter.format(typeof input === "string" ? new Date(input) : input);
}

export function formatDateTimeWib(input: Date | string): string {
  return `${dateTimeFormatter.format(typeof input === "string" ? new Date(input) : input)} WIB`;
}

const shortDateTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: WIB_TIME_ZONE,
  dateStyle: "medium",
  timeStyle: "short",
});

export function formatShortDateTimeWib(input: Date | string): string {
  const formatted = shortDateTimeFormatter.format(typeof input === "string" ? new Date(input) : input);
  return `${formatted.replace(",", "")} WIB`;
}

const compactDateFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: WIB_TIME_ZONE,
  dateStyle: "medium",
});
const compactTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: WIB_TIME_ZONE,
  timeStyle: "short",
});

export function formatShortDateWib(input: Date | string): string {
  return compactDateFormatter.format(typeof input === "string" ? new Date(input) : input);
}

export function formatCompactDateTimeWib(input: Date | string): string {
  const date = typeof input === "string" ? new Date(input) : input;
  return `${compactDateFormatter.format(date)}, ${compactTimeFormatter.format(date)}`;
}

export function formatCityName(city: { name: string; type: "kabupaten" | "kota" }): string {
  return city.type === "kabupaten" ? `Kab. ${city.name}` : city.name;
}

export function formatRelativeTime(input: Date | string, now: Date = new Date()): string {
  const date = typeof input === "string" ? new Date(input) : input;
  const diffSeconds = Math.round((now.getTime() - date.getTime()) / 1000);
  if (diffSeconds < 60) return "baru saja";
  const minutes = Math.floor(diffSeconds / 60);
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} hari lalu`;
  return formatDateWib(date);
}

export function formatTimeAgo(input: Date | string, now: Date = new Date()): string {
  const date = typeof input === "string" ? new Date(input) : input;
  const minutes = Math.floor(Math.max(0, now.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) return "baru saja";
  if (minutes < 60) return `${minutes} menit yang lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam yang lalu`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} hari yang lalu`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} bulan yang lalu`;
  return `${Math.floor(days / 365)} tahun yang lalu`;
}
