export const WIB_TIME_ZONE = "Asia/Jakarta";
export const WIB_OFFSET_MINUTES = 7 * 60;

function pad(value: number, length = 2): string {
  return String(value).padStart(length, "0");
}

export function toWibIso(input: Date | string | number): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError("Invalid date");
  }
  const shifted = new Date(date.getTime() + WIB_OFFSET_MINUTES * 60_000);
  return (
    `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}` +
    `T${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}:${pad(shifted.getUTCSeconds())}+07:00`
  );
}

export function toWibIsoOrNull(input: Date | string | number | null | undefined): string | null {
  if (input === null || input === undefined) return null;
  return toWibIso(input);
}

export function wibDateParts(input: Date): { year: number; month: number; day: number } {
  const shifted = new Date(input.getTime() + WIB_OFFSET_MINUTES * 60_000);
  return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1, day: shifted.getUTCDate() };
}

export function startOfWibDay(input: Date): Date {
  const { year, month, day } = wibDateParts(input);
  return new Date(Date.UTC(year, month - 1, day) - WIB_OFFSET_MINUTES * 60_000);
}

export function wibDayKey(input: Date): string {
  const { year, month, day } = wibDateParts(input);
  return `${year}-${pad(month)}-${pad(day)}`;
}

export function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

export function addHours(date: Date, hours: number): Date {
  return addMinutes(date, hours * 60);
}

export function addDays(date: Date, days: number): Date {
  return addHours(date, days * 24);
}
