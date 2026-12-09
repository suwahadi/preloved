export type PayoutChannelKind = "bank" | "ewallet";

export type PayoutChannel = { code: string; name: string; kind: PayoutChannelKind };

export const payoutChannels: readonly PayoutChannel[] = [
  { code: "bca", name: "BCA", kind: "bank" },
  { code: "bni", name: "BNI", kind: "bank" },
  { code: "bri", name: "BRI", kind: "bank" },
  { code: "mandiri", name: "Bank Mandiri", kind: "bank" },
  { code: "bsi", name: "Bank Syariah Indonesia", kind: "bank" },
  { code: "btn", name: "BTN", kind: "bank" },
  { code: "cimb", name: "CIMB Niaga", kind: "bank" },
  { code: "danamon", name: "Bank Danamon", kind: "bank" },
  { code: "permata", name: "PermataBank", kind: "bank" },
  { code: "ocbc", name: "OCBC", kind: "bank" },
  { code: "maybank", name: "Maybank Indonesia", kind: "bank" },
  { code: "panin", name: "Panin Bank", kind: "bank" },
  { code: "mega", name: "Bank Mega", kind: "bank" },
  { code: "btpn", name: "SMBC Indonesia (Jenius)", kind: "bank" },
  { code: "jago", name: "Bank Jago", kind: "bank" },
  { code: "seabank", name: "SeaBank", kind: "bank" },
  { code: "blu", name: "blu by BCA Digital", kind: "bank" },
  { code: "bjb", name: "Bank BJB", kind: "bank" },
  { code: "jatim", name: "Bank Jatim", kind: "bank" },
  { code: "jateng", name: "Bank Jateng", kind: "bank" },
  { code: "dki", name: "Bank DKI", kind: "bank" },
  { code: "gopay", name: "GoPay", kind: "ewallet" },
  { code: "ovo", name: "OVO", kind: "ewallet" },
  { code: "dana", name: "DANA", kind: "ewallet" },
  { code: "shopeepay", name: "ShopeePay", kind: "ewallet" },
  { code: "linkaja", name: "LinkAja", kind: "ewallet" },
];

export const payoutChannelCodes = payoutChannels.map((channel) => channel.code);

export function findPayoutChannel(code: string): PayoutChannel | undefined {
  return payoutChannels.find((channel) => channel.code === code);
}

export const ACCOUNT_NUMBER_PATTERN = /^[0-9]{6,20}$/;

export function normalizeAccountNumber(input: string): string {
  return input.replace(/[\s.-]/g, "");
}
