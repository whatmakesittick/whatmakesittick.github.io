import { lerp } from '@core/math';
import type { OceanChoices, OceanReading, YearId } from '../ids';
import { CYCLE_MONTHS } from '../model/calendar';
import { createOcean, readOcean } from '../model/ocean';
import { shownYear } from '../state';

export interface EnsoCurves {
  readonly surface: readonly number[];
  readonly layer: readonly number[];
}

export const SAMPLES_PER_MONTH = 20;
const SAMPLE_COUNT = CYCLE_MONTHS * SAMPLES_PER_MONTH + 1;

const scratch: OceanReading = createOcean();
const curvesByYear = new Map<YearId, EnsoCurves>();

export function graphedYear(choices: OceanChoices): YearId {
  return shownYear(choices) ?? 'el-nino';
}

function readCurves(year: YearId): EnsoCurves {
  const samples = Array.from({ length: SAMPLE_COUNT }, (_, index) => {
    const choices = { year, waves: 'series', wind: null } as const;
    const { anomalyC, eastDepthM } = readOcean(index / SAMPLES_PER_MONTH, choices, scratch);
    return { anomalyC, eastDepthM };
  });
  return {
    surface: samples.map(({ anomalyC }) => anomalyC),
    layer: samples.map(({ eastDepthM }) => eastDepthM),
  };
}

export function curvesOf(year: YearId): EnsoCurves {
  const known = curvesByYear.get(year);
  if (known) return known;
  const curves = readCurves(year);
  curvesByYear.set(year, curves);
  return curves;
}

export function valueAt(curve: readonly number[], month: number): number {
  const place = month * SAMPLES_PER_MONTH;
  const from = Math.min(Math.floor(place), curve.length - 2);
  return lerp(curve[from], curve[from + 1], place - from);
}
