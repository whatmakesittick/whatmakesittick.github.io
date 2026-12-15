import { formatFixed, formatNumber } from '@core/format';
import { t } from '@core/i18n';
import type { VehicleId } from '../ids';
import { BOOSTER_ENGINES, SHIP_SEA_LEVEL_ENGINES, clockParts } from '../model';
import type { WeightRange } from '../model';

const METRES_PER_KILOMETRE = 1000;
const TENTHS = 1;
const HUNDREDTHS = 2;

export const ENGINE_TOTALS: Readonly<Record<VehicleId, number>> = {
  booster: BOOSTER_ENGINES,
  ship: SHIP_SEA_LEVEL_ENGINES,
};

const ENGINE_KEYS: Readonly<Record<VehicleId, string>> = {
  booster: 'units.enginesOf',
  ship: 'units.seaLevelOf',
};

function whole(value: number): string {
  return formatNumber(Math.round(value));
}

export function formatHeight(metres: number): string {
  const rounded = Math.round(Math.max(0, metres));
  if (rounded < METRES_PER_KILOMETRE) return t('units.metres', { value: formatNumber(rounded) });
  return t('units.kilometres', { value: formatFixed(metres / METRES_PER_KILOMETRE, TENTHS) });
}

export function formatKmh(kmh: number): string {
  return t('units.kmh', { value: whole(kmh) });
}

export function formatSeconds(seconds: number): string {
  return t('units.seconds', { value: formatFixed(seconds, TENTHS) });
}

export function formatHoursMinutes(seconds: number): string {
  const { hours, minutes } = clockParts(seconds);
  return t('units.hoursMinutes', { hours: formatNumber(hours), minutes: formatNumber(minutes) });
}

export function formatEngines(vehicle: VehicleId, count: number): string {
  return t(ENGINE_KEYS[vehicle], {
    count: formatNumber(count),
    total: formatNumber(ENGINE_TOTALS[vehicle]),
  });
}

export function formatTonnes(tonnes: number): string {
  return t('units.tonnes', { value: whole(tonnes) });
}

export function formatTonnesRange(low: number, high: number): string {
  return t('units.tonnesRange', { low: whole(low), high: whole(high) });
}

export function formatThrust(meganewtons: number): string {
  return t('units.meganewtons', { value: formatFixed(meganewtons, TENTHS) });
}

export function formatLoadForce(meganewtons: number): string {
  return t('units.meganewtons', { value: formatFixed(meganewtons, HUNDREDTHS) });
}

export function formatGees(gees: number): string {
  return t('units.gees', { value: formatFixed(gees, TENTHS) });
}

export function formatTimesWeight({ low, high }: WeightRange): string {
  return t('units.timesWeight', {
    low: formatFixed(low, TENTHS),
    high: formatFixed(high, TENTHS),
  });
}

export function formatWhales(count: number): string {
  return t('units.whales', { value: formatFixed(count, TENTHS) });
}
