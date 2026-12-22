import { formatCompact, formatFixed, formatNumber } from '@core/format';
import { currentLanguage, t } from '@core/i18n';
import type { LanguageCode } from '@core/i18n';
import type { EndingId, TrapOutcome } from '../ids';
import { phaseAt } from '../model/phases';

const DETAILED_BELOW = 10;
const DETAILED_DIGITS = 1;
const CURRENT_DIGITS = 1;
const CLOCK_DIGITS = { usual: 1, breakdown: 2, disruption: 3 } as const;
const MS_PER_SECOND = 1000;
const MILLION = 1e6;
const SHORT_DIGITS = 2;
const COUNTS_IN_TEN_THOUSANDS: ReadonlySet<LanguageCode> = new Set<LanguageCode>(['zh', 'ja']);

export const LEAST_TWIST_SHOWN = 0.02;

function compact(value: number): string {
  if (value >= DETAILED_BELOW) return formatNumber(Math.round(value));
  return formatFixed(value, DETAILED_DIGITS);
}

export function clockDigits(phase: number, ending: EndingId): number {
  const id = phaseAt(phase);
  if (id === 'breakdown') return CLOCK_DIGITS.breakdown;
  if (id === 'end' && ending === 'disruption') return CLOCK_DIGITS.disruption;
  return CLOCK_DIGITS.usual;
}

export function formatSeconds(seconds: number, digits: number): string {
  return t('units.seconds', { value: formatFixed(seconds, digits) });
}

export function formatMillionDegrees(million: number): string {
  const value = COUNTS_IN_TEN_THOUSANDS.has(currentLanguage())
    ? formatCompact(million * MILLION, SHORT_DIGITS)
    : compact(million);
  return t('units.millionDegrees', { value });
}

export function formatMegaamperes(current: number): string {
  return t('units.megaamperes', { value: formatFixed(current, CURRENT_DIGITS) });
}

export function formatMegawatts(power: number): string {
  const whole = Math.round(power);
  if (whole === 0) return t('units.noFusion');
  return t('units.megawatts', { value: formatNumber(whole) });
}

export function formatPower(fusion: number, heating: number): string {
  const out = Math.round(fusion);
  if (out === 0) return t('units.noFusion');
  return t('units.powerValue', {
    out: formatNumber(out),
    in: formatNumber(Math.round(heating)),
  });
}

export function formatLaps(laps: number): string {
  return t('units.laps', { value: compact(laps) });
}

export function formatTwist(twist: number): string {
  return twist < LEAST_TWIST_SHOWN ? t('units.noTwist') : formatLaps(1 / twist);
}

export function formatOutcome(outcome: TrapOutcome): string {
  return t(`units.outcome.${outcome}`);
}

export function formatPace(milliseconds: number): string {
  if (milliseconds > MS_PER_SECOND) {
    return t('units.paceSeconds', { value: compact(milliseconds / MS_PER_SECOND) });
  }
  return t('units.pace', { value: compact(milliseconds) });
}
