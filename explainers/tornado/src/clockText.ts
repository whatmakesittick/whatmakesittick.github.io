import { LOCAL_OFFSET_MINUTES, utcMsAt } from './model/clock';

const MINUTE_MS = 60_000;
const HALF_A_SECOND_MS = 500;
const TIME = { from: 11, to: 16 } as const;

export function timeText(minutes: number): string {
  const local = utcMsAt(minutes) + LOCAL_OFFSET_MINUTES * MINUTE_MS + HALF_A_SECOND_MS;
  return new Date(local).toISOString().slice(TIME.from, TIME.to);
}
