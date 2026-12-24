import { formatFixed, formatNumber } from '@core/format';
import { t } from '@core/i18n';
import type { BeatId, BurstOutcome } from '../ids';
import { beatAt } from '../model/phases';

export const NO_VALUE = '–';

const CLOCK_DIGITS: Readonly<Record<BeatId, number>> = {
  packed: 1,
  launch: 3,
  climb: 1,
  crack: 3,
  open: 2,
  change: 2,
  fade: 2,
};

const EARLY_CLIMB = { below: 1, digits: 2 } as const;
const DETAILED_BELOW = 10;
const DETAILED_DIGITS = 1;
const FUSE_DIGITS = 1;
const MS_PER_SECOND = 1000;
const KMH_PER_MS = 3.6;
const STILL_BELOW_KMH = 5;
const SPEED_STEPS = { fastFrom: 200, slow: 10, fast: 50 } as const;

function compact(value: number): string {
  const detailed = Number(value.toFixed(DETAILED_DIGITS)) < DETAILED_BELOW;
  return detailed ? formatFixed(value, DETAILED_DIGITS) : formatNumber(Math.round(value));
}

function shownSpeed(metresPerSecond: number): number {
  const kmh = Math.abs(metresPerSecond) * KMH_PER_MS;
  if (kmh < STILL_BELOW_KMH) return 0;
  const step = kmh < SPEED_STEPS.fastFrom ? SPEED_STEPS.slow : SPEED_STEPS.fast;
  return Math.round(kmh / step) * step;
}

function clockDigits(beat: BeatId, clock: number): number {
  const { below, digits } = EARLY_CLIMB;
  const early = beat === 'climb' && Number(clock.toFixed(digits)) < below;
  return early ? digits : CLOCK_DIGITS[beat];
}

export function clockSeconds(phase: number, clock: number): string {
  return formatFixed(clock, clockDigits(beatAt(phase), clock));
}

export function formatClock(phase: number, clock: number | null): string {
  if (clock === null) return t('units.notYet');
  return t('units.seconds', { value: clockSeconds(phase, clock) });
}

export function formatFuse(seconds: number): string {
  return t('units.seconds', { value: formatFixed(seconds, FUSE_DIGITS) });
}

export function formatMetres(metres: number): string {
  return t('units.metres', { value: compact(Math.max(metres, 0)) });
}

export function formatStarSize(millimetres: number): string {
  return t('units.millimetres', { value: formatFixed(millimetres, DETAILED_DIGITS) });
}

export function formatShellSpeed(metresPerSecond: number): string {
  const shown = shownSpeed(metresPerSecond);
  if (shown === 0) return t('units.still');
  const key = metresPerSecond > 0 ? 'units.speedUp' : 'units.speedDown';
  return t(key, { value: formatNumber(shown) });
}

export function formatStarSpeed(metresPerSecond: number, together: boolean): string {
  const key = together ? 'units.speedStar' : 'units.speedFastest';
  return t(key, { value: formatNumber(shownSpeed(metresPerSecond)) });
}

export function formatOutcome(outcome: BurstOutcome): string {
  return t(`units.outcome.${outcome}`);
}

export function formatPace(milliseconds: number | null): string {
  if (milliseconds === null) return t('units.notYet');
  if (milliseconds > MS_PER_SECOND) {
    return t('units.paceSeconds', { value: compact(milliseconds / MS_PER_SECOND) });
  }
  return t('units.pace', { value: compact(milliseconds) });
}
