import { toDegrees, toRadians } from '@core/math';
import { EVENT_IDS } from '../ids';
import type { EventId, MonthId } from '../ids';
import { ELEMENTS } from './elements';
import { OBLIQUITY_DEG, TILT_TOP } from './scale';

export type MonthResult = 'total' | 'ring' | 'miss';

export interface EclipseEvent {
  readonly date: readonly [year: number, month: number, day: number];
  readonly nearestUt: number;
  readonly missKm: number;
  readonly gamma: number;
  readonly moonKm: number;
  readonly result: MonthResult;
}

type EventRow = readonly [
  month: number,
  day: number,
  nearestUt: number,
  missKm: number,
  gamma: number,
  moonKm: number,
  result: MonthResult,
];

const MONTH_ROWS: Readonly<Record<MonthId, EventRow>> = {
  jan7: [1, 7, 75_365, -20_350, -3.191, 406_516, 'miss'],
  feb6: [2, 6, 57_579, -1880, -0.295, 402_706, 'ring'],
  mar8: [3, 8, 32_628, 16_420, 2.574, 394_402, 'miss'],
  apr6: [4, 6, 84_439, 28_860, 4.525, 383_706, 'miss'],
  may6: [5, 6, 39_627, 32_620, 5.115, 372_972, 'miss'],
  jun4: [6, 4, 72_222, 27_760, 4.353, 364_214, 'miss'],
  jul4: [7, 4, 12_270, 16_230, 2.544, 358_782, 'miss'],
  aug2: [8, 2, 36_401, 906, 0.142, 357_384, 'total'],
  aug31: [8, 31, 62_394, -14_820, -2.323, 360_234, 'miss'],
  sep30: [9, 30, 7863, -27_290, -4.278, 367_079, 'miss'],
  oct29: [10, 29, 48_792, -32_960, -5.167, 377_021, 'miss'],
  nov28: [11, 28, 13_736, -29_300, -4.594, 388_301, 'miss'],
  dec27: [12, 27, 74_308, -16_300, -2.555, 398_454, 'miss'],
};

const YEAR = 2027;
const LAST: EclipseEvent = {
  date: [2026, 8, 12],
  nearestUt: 63_956,
  missKm: 5726,
  gamma: 0.898,
  moonKm: 366_974,
  result: 'total',
};

function eventOf(id: EventId): EclipseEvent {
  if (id === 'last') return LAST;
  const [month, day, nearestUt, missKm, gamma, moonKm, result] = MONTH_ROWS[id];
  return { date: [YEAR, month, day], nearestUt, missKm, gamma, moonKm, result };
}

export const EVENTS = Object.fromEntries(EVENT_IDS.map((id) => [id, eventOf(id)])) as Readonly<
  Record<EventId, EclipseEvent>
>;

export interface MoonPath {
  readonly roll: number;
  readonly node: number;
}

export function rollOf(event: EventId): number {
  const [declination, change] = ELEMENTS[event].d;
  const tilt = toRadians(OBLIQUITY_DEG);
  const sine = Math.sin(toRadians(declination)) / Math.sin(tilt);
  const cosine = Math.sign(change) * Math.sqrt(Math.max(0, 1 - sine ** 2));
  return Math.atan(Math.tan(tilt) * cosine);
}

export function moonPath(event: EventId): MoonPath {
  const { x, y } = ELEMENTS[event];
  const roll = rollOf(event);
  const angle = Math.asin(EVENTS[event].gamma / TILT_TOP);
  const climbs = Math.atan(y[1] / x[1]) > roll;
  return { roll, node: climbs ? angle : Math.PI - angle };
}

export function pathHeight(theta: number, node: number): number {
  return TILT_TOP * Math.sin(theta + node);
}

export function missDegrees(event: EventId): number {
  const { missKm, moonKm } = EVENTS[event];
  return toDegrees(Math.asin(missKm / moonKm));
}
