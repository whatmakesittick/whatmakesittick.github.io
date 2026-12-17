import { formatNumber } from '@core/format';
import { t } from '@core/i18n';

const PERCENT = 100;
const RPM_STEP = 10;
const STRAIGHT_UP_FROM_DEG = 89.5;
const FACING_FORWARD_BELOW_DEG = 0.5;

function whole(value: number): string {
  return formatNumber(Math.round(value));
}

export function percentOf(share: number): number {
  return Math.round(share * PERCENT);
}

export function roundRpm(rpm: number): number {
  return Math.round(rpm / RPM_STEP) * RPM_STEP;
}

export function formatKmh(kmh: number): string {
  return t('units.kmh', { value: whole(kmh) });
}

export function formatMetres(metres: number): string {
  return t('units.metres', { value: whole(Math.max(0, metres)) });
}

export function formatPercent(share: number): string {
  return t('units.percent', { value: formatNumber(percentOf(share)) });
}

export function formatPercentOfWeight(share: number): string {
  return t('units.percentOfWeight', { value: formatNumber(percentOf(share)) });
}

export function formatRpm(rpm: number): string {
  return t('units.rpm', { value: formatNumber(roundRpm(rpm)) });
}

export function formatRpmOfFour(rpm: number): string {
  return t('units.rpmOfFour', { value: formatNumber(roundRpm(rpm)) });
}

export function formatTilt(degrees: number): string {
  if (degrees >= STRAIGHT_UP_FROM_DEG) return t('units.tiltUp');
  if (degrees < FACING_FORWARD_BELOW_DEG) return t('units.tiltForward');
  return t('units.degrees', { value: whole(degrees) });
}

export function formatEarlyTilt(degrees: number): string {
  return t('units.degreesEarly', { value: whole(degrees) });
}
