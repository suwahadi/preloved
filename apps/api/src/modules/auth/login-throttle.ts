import { now } from "../../lib/time/clock";

const WINDOW_MS = 15 * 60_000;
const ACCOUNT_LOCK_THRESHOLD = 5;
const ACCOUNT_BASE_LOCK_MS = 30_000;
const ACCOUNT_MAX_LOCK_MS = 15 * 60_000;
const IP_LOCK_THRESHOLD = 20;
const IP_LOCK_MS = 15 * 60_000;
const CAPTCHA_THRESHOLD = 3;

type FailureState = { failures: number[]; lockedUntil: number; lockLevel: number };

const accountStates = new Map<string, FailureState>();
const ipStates = new Map<string, FailureState>();

function getState(map: Map<string, FailureState>, key: string): FailureState {
  let state = map.get(key);
  if (!state) {
    state = { failures: [], lockedUntil: 0, lockLevel: 0 };
    map.set(key, state);
  }
  const cutoff = now().getTime() - WINDOW_MS;
  state.failures = state.failures.filter((timestamp) => timestamp > cutoff);
  if (state.failures.length === 0 && state.lockedUntil <= now().getTime()) state.lockLevel = 0;
  return state;
}

export function loginLockRemainingMs(email: string, ip: string): number {
  const current = now().getTime();
  const account = getState(accountStates, email);
  const address = getState(ipStates, ip);
  return Math.max(0, account.lockedUntil - current, address.lockedUntil - current);
}

export function loginRequiresCaptcha(email: string, ip: string): boolean {
  return (
    getState(accountStates, email).failures.length >= CAPTCHA_THRESHOLD ||
    getState(ipStates, ip).failures.length >= CAPTCHA_THRESHOLD
  );
}

export function recordLoginFailure(email: string, ip: string): void {
  const current = now().getTime();
  const account = getState(accountStates, email);
  account.failures.push(current);
  if (account.failures.length >= ACCOUNT_LOCK_THRESHOLD) {
    const duration = Math.min(ACCOUNT_BASE_LOCK_MS * 2 ** account.lockLevel, ACCOUNT_MAX_LOCK_MS);
    account.lockedUntil = current + duration;
    account.lockLevel += 1;
  }
  const address = getState(ipStates, ip);
  address.failures.push(current);
  if (address.failures.length >= IP_LOCK_THRESHOLD) {
    address.lockedUntil = current + IP_LOCK_MS;
  }
}

export function recordLoginSuccess(email: string): void {
  accountStates.delete(email);
}

export function resetLoginThrottle(): void {
  accountStates.clear();
  ipStates.clear();
}
