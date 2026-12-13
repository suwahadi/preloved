const settingsChildren: ReadonlyArray<string> = [
  "/account/profile",
  "/account/security",
  "/account/notifications",
  "/account/addresses",
  "/account/bank-accounts",
  "/account/blocked-users",
  "/account/delete",
];

export const ACCOUNT_HUB_PATH = "/account";
export const ACCOUNT_SETTINGS_PATH = "/account/settings";

export function memberBackHref(active: string | undefined): string {
  if (active && settingsChildren.includes(active)) return ACCOUNT_SETTINGS_PATH;
  return ACCOUNT_HUB_PATH;
}
