import { formatFixed, formatNumber } from '@core/format';
import { t } from '@core/i18n';
import type { PartPlace } from '../ids';

export type FeetDown = 'left' | 'right' | 'both';

export const PERCENT = 100;
const CENTIMETRES_PER_METRE = 100;
const NEWTONS_PER_KILONEWTON = 1000;
export const CLOCK_DIGITS = 1;
const KILONEWTON_DIGITS = 1;
const TURN_DIGITS = 1;

const FEET_KEYS: Readonly<Record<FeetDown, string>> = {
  left: 'units.feetLeft',
  right: 'units.feetRight',
  both: 'units.feetBoth',
};

export function whole(value: number): string {
  return formatNumber(Math.round(value));
}

export function percentOf(share: number): number {
  return Math.round(share * PERCENT);
}

export function formatClock(seconds: number): string {
  return t('units.seconds', { value: formatFixed(seconds, CLOCK_DIGITS) });
}

export function formatDegrees(degrees: number): string {
  return t('units.degrees', { value: whole(degrees) });
}

export function formatKilonewtons(newtons: number): string {
  return t('units.kilonewtons', {
    value: formatFixed(newtons / NEWTONS_PER_KILONEWTON, KILONEWTON_DIGITS),
  });
}

export function formatNewtons(newtons: number): string {
  return t('units.newtons', { value: whole(newtons) });
}

export function formatPercent(share: number): string {
  return t('units.percent', { value: formatNumber(percentOf(share)) });
}

export function formatLead(metres: number): string {
  const centimetres = Math.round(metres * CENTIMETRES_PER_METRE);
  if (centimetres === 0) return t('units.leadAbove');
  const key = centimetres > 0 ? 'units.leadAhead' : 'units.leadBehind';
  return t(key, { value: formatNumber(Math.abs(centimetres)) });
}

export function formatTurns(turns: number): string {
  return t('units.turns', { value: formatFixed(turns, TURN_DIGITS) });
}

export function formatGrip(squeeze: number, limit: number): string {
  return t('units.gripValue', { grip: whole(squeeze), limit: whole(limit) });
}

export function formatEmptyHand(): string {
  return t('units.emptyHand');
}

export function formatPlace(place: PartPlace): string {
  return t(`units.place.${place}`);
}

export function formatFeet(feet: FeetDown): string {
  return t(FEET_KEYS[feet]);
}
