import { formatFixed, formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { RING, toBar } from '../model';

const METRES_PER_KILOMETRE = 1000;
const FINE_BELOW_M = 10;
const TENTHS = 1;
const HUNDREDTHS = 2;

function whole(value: number): string {
  return formatNumber(Math.round(value));
}

export function formatLength(metres: number): string {
  const length = Math.max(0, metres);
  if (length >= METRES_PER_KILOMETRE)
    return t('units.kilometres', { value: formatFixed(length / METRES_PER_KILOMETRE, TENTHS) });
  if (length >= FINE_BELOW_M) return t('units.metres', { value: whole(length) });
  return t('units.metresFine', { value: formatFixed(length, HUNDREDTHS) });
}

export function formatMetres(metres: number): string {
  return t('units.metres', { value: whole(metres) });
}

export function formatBar(kpa: number): string {
  return t('units.bar', { value: formatFixed(toBar(kpa), TENTHS) });
}

export function formatMeganewtons(meganewtons: number): string {
  return t('units.meganewtons', { value: whole(meganewtons) });
}

export function formatMeganewtonsFine(meganewtons: number): string {
  return t('units.meganewtons', { value: formatFixed(meganewtons, TENTHS) });
}

export function formatTonnes(tonnes: number): string {
  return t('units.tonnes', { value: whole(tonnes) });
}

export function formatMmPerMin(mmPerMin: number): string {
  return t('units.mmPerMin', { value: whole(mmPerMin) });
}

export function formatMetresPerDay(metresPerDay: number): string {
  return t('units.metresPerDay', { value: formatFixed(metresPerDay, TENTHS) });
}

export function formatRpm(rpm: number): string {
  return t('units.rpm', { value: formatFixed(rpm, TENTHS) });
}

export function formatKmh(kmh: number): string {
  return t('units.kmh', { value: whole(kmh) });
}

export function formatMinutes(minutes: number): string {
  return t('units.minutes', { value: whole(minutes) });
}

export function formatPushed(metres: number): string {
  return t('units.pushedOf', {
    value: formatFixed(metres, TENTHS),
    total: formatNumber(RING.width),
  });
}

export function formatSegments(count: number): string {
  return t('units.segmentsOf', {
    count: formatNumber(count),
    total: formatNumber(RING.segments),
  });
}

export function formatRingsSince(count: number): string {
  return t('units.ringsSince', { count: formatNumber(count) });
}
