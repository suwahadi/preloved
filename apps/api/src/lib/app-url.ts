import { getEnv } from "../config/env";

export function appLink(path: string): string {
  return `${getEnv().APP_URL.replace(/\/+$/, "")}${path}`;
}
