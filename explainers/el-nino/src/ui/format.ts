import { formatFixed, formatNumber } from '@core/format';
import { t } from '@core/i18n';
import type { PlaceId } from '../ids';

const TENTHS = 1;
const DEPTH_STEP_M = 10;
const PUSH_STEP_M = 5;
const LEVEL_STEP_CM = 5;
const EDGE_STEP_KM = 500;
const REACHES_THE_COAST_KM = 9000;

function rounded(value: number, step: number): number {
  return Math.round(value / step) * step;
}

function amount(unit: 'metres' | 'centimetres', value: number, step: number): string {
  const shown = rounded(value, step);
  return shown === 0 ? t('units.none') : t(`units.${unit}`, { value: formatNumber(shown) });
}

export function formatDepth(depthM: number): string {
  return amount('metres', depthM, DEPTH_STEP_M);
}

export function formatPush(deeperM: number): string {
  return amount('metres', deeperM, PUSH_STEP_M);
}

export function formatLevel(centimetres: number): string {
  return amount('centimetres', centimetres, LEVEL_STEP_CM);
}

export function formatWind(metresPerSecond: number): string {
  return t('units.metresPerSecond', { value: formatFixed(metresPerSecond, TENTHS) });
}

export function formatWater(celsius: number): string {
  return t('units.degrees', { value: formatNumber(Math.round(celsius)) });
}

export function formatAnomaly(celsius: number): string {
  const shown = Number(Math.abs(celsius).toFixed(TENTHS));
  if (shown === 0) return t('units.normal');
  return t(celsius > 0 ? 'units.above' : 'units.below', { value: formatFixed(shown, TENTHS) });
}

export function formatWarmEdge(kilometres: number): string {
  const shown = rounded(kilometres, EDGE_STEP_KM);
  if (shown >= REACHES_THE_COAST_KM) return t('units.toTheCoast');
  if (shown === 0) return t('units.usualPlace');
  return t(shown > 0 ? 'units.furtherEast' : 'units.furtherWest', {
    value: formatNumber(Math.abs(shown)),
  });
}

export function formatPlace(kind: 'placeEffect' | 'placeWhen', place: PlaceId | null): string {
  return t(`units.${kind}.${place ?? 'none'}`);
}
