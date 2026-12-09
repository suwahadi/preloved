let frozenTime: number | undefined;

export function now(): Date {
  return frozenTime === undefined ? new Date() : new Date(frozenTime);
}

export function setClockForTesting(date: Date | undefined): void {
  frozenTime = date?.getTime();
}

export function advanceClockForTesting(milliseconds: number): void {
  frozenTime = (frozenTime ?? Date.now()) + milliseconds;
}
