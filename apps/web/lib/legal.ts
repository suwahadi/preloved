export const legalTypes = ["terms", "privacy", "prohibited_items"] as const;

export type LegalType = (typeof legalTypes)[number];

export const legalPublicPaths: Record<LegalType, string> = {
  terms: "/terms",
  privacy: "/privacy",
  prohibited_items: "/prohibited-items",
};
