export function minimumOfferAmount(
  price: number,
  minOfferPercent: number,
  minOfferPrice: number | null,
): number {
  const byPercent = Math.floor((price * minOfferPercent + 99) / 100);
  return Math.max(byPercent, minOfferPrice ?? 0, 1);
}

export type OfferAmountCheck = "ok" | "too_low" | "too_high";

export function checkOfferAmount(
  amount: number,
  price: number,
  minOfferPercent: number,
  minOfferPrice: number | null,
): OfferAmountCheck {
  if (amount >= price) return "too_high";
  if (amount < minimumOfferAmount(price, minOfferPercent, minOfferPrice)) return "too_low";
  return "ok";
}
