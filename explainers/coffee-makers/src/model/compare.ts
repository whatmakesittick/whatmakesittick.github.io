import type { MachineId } from '../ids';

export const COMPARE_ROW_IDS = [
  'pressure',
  'time',
  'ratio',
  'strength',
  'yield',
  'caffeine',
] as const;

export type CompareRowId = (typeof COMPARE_ROW_IDS)[number];

export interface CompareValue {
  format: string;
  values: Readonly<Record<string, number>>;
  digits?: number;
}

export type Comparison = Readonly<Record<CompareRowId, CompareValue>>;

export const COMPARISON: Readonly<Record<MachineId, Comparison>> = {
  moka: {
    pressure: { format: 'barAbout', values: { bar: 1.5 } },
    time: { format: 'minutesAbout', values: { minutes: 5 } },
    ratio: { format: 'ratio', values: { water: 10 } },
    strength: { format: 'percentRange', values: { min: 2, max: 3.5 } },
    yield: { format: 'percentRange', values: { min: 29, max: 31 } },
    caffeine: { format: 'caffeine', values: { mg: 50, ml: 40 } },
  },
  drip: {
    pressure: { format: 'barAbout', values: { bar: 0.004 } },
    time: { format: 'minutesAbout', values: { minutes: 8 } },
    ratio: { format: 'ratioRange', values: { min: 16, max: 18 } },
    strength: { format: 'percentRange', values: { min: 1, max: 1.5 }, digits: 1 },
    yield: { format: 'percentAbout', values: { percent: 19 } },
    caffeine: { format: 'caffeine', values: { mg: 95, ml: 237 } },
  },
  espresso: {
    pressure: { format: 'barAbout', values: { bar: 9 } },
    time: { format: 'secondsRange', values: { min: 25, max: 32 } },
    ratio: { format: 'ratio', values: { water: 2 } },
    strength: { format: 'percentRange', values: { min: 4, max: 9 } },
    yield: { format: 'percentGuide', values: { min: 18, max: 22 } },
    caffeine: { format: 'caffeine', values: { mg: 63, ml: 30 } },
  },
};
