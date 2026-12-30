import { formatFixed, formatNumber } from '@core/format';
import { t } from '@core/i18n';
import type { OutcomeReading } from '../ids';
import { DAY, HOUR, MINUTE } from '../model';

const TENTHS = 1;
const PERCENT = 100;

interface Rounding {
  readonly below: number;
  readonly step: number;
}

const HEIGHT_TENTHS_BELOW_KM = 9.95;
const HEIGHT_KM: readonly Rounding[] = [
  { below: 999.5, step: 1 },
  { below: Infinity, step: 100 },
];
const SPEED_KMH: readonly Rounding[] = [
  { below: 99.5, step: 1 },
  { below: 995, step: 10 },
  { below: Infinity, step: 100 },
];
const MASS_TENTHS_BELOW_T = 19.95;
const MASS_T: readonly Rounding[] = [
  { below: 999.5, step: 1 },
  { below: Infinity, step: 10 },
];
const MISS_STEP_KM = 100;
const FUEL_STEP_T = 10;
const THRUST_STEP_KN = 100;
const CUTOFF_SPEED_STEP_KMH = 100;

export function rounded(value: number, step = 1): number {
  return Math.round(value / step) * step;
}

function byStep(value: number, roundings: readonly Rounding[]): string {
  const step = roundings.find(({ below }) => value < below)?.step;
  return formatNumber(rounded(value, step));
}

function whole(value: number): string {
  return formatNumber(Math.round(value));
}

function split(total: number, size: number): readonly [whole: number, rest: number] {
  const count = Math.floor(total / size);
  return [count, total - count * size];
}

function hoursAndMinutes(minutes: number): Record<'hours' | 'minutes', string> {
  const [hours, rest] = split(minutes, HOUR / MINUTE);
  return { hours: formatNumber(hours), minutes: formatNumber(rest) };
}

function minutesAndSeconds(seconds: number): Record<'minutes' | 'seconds', string> {
  const [minutes, rest] = split(seconds, MINUTE);
  return { minutes: formatNumber(minutes), seconds: formatNumber(rest) };
}

function countdownText(left: number): string {
  if (left > HOUR) return t('units.clock.toHours', hoursAndMinutes(Math.ceil(left / MINUTE)));
  if (left > MINUTE) {
    return t('units.clock.toMinutes', { minutes: formatNumber(Math.ceil(left / MINUTE)) });
  }
  return t('units.clock.toSeconds', { seconds: formatNumber(Math.ceil(left)) });
}

export function clockText(seconds: number): string {
  if (seconds < 0) return countdownText(-seconds);
  const flown = Math.floor(seconds);
  if (flown < MINUTE) return t('units.clock.seconds', { seconds: formatNumber(flown) });
  if (flown < HOUR) return t('units.clock.minutes', minutesAndSeconds(flown));
  if (flown < DAY) return t('units.clock.hours', hoursAndMinutes(Math.floor(flown / MINUTE)));
  const [days, rest] = split(flown, DAY);
  return t('units.clock.days', {
    days: formatNumber(days),
    hours: formatNumber(Math.floor(rest / HOUR)),
  });
}

export function formatHeight(kilometres: number): string {
  const value =
    kilometres < HEIGHT_TENTHS_BELOW_KM
      ? formatFixed(kilometres, TENTHS)
      : byStep(kilometres, HEIGHT_KM);
  return t('units.kilometres', { value });
}

export function formatKilometres(kilometres: number): string {
  return t('units.kilometres', { value: whole(kilometres) });
}

export function formatSpeed(kmh: number): string {
  return t('units.kmh', { value: byStep(kmh, SPEED_KMH) });
}

export function formatMass(tonnes: number): string {
  const value = tonnes < MASS_TENTHS_BELOW_T ? formatFixed(tonnes, TENTHS) : byStep(tonnes, MASS_T);
  return t('units.tonnes', { value });
}

export function formatTank(tonnes: number, full: number): string {
  return t('units.tank', { value: whole(tonnes), percent: whole((tonnes / full) * PERCENT) });
}

export function formatFillTime(minutes: number): string {
  return t('units.duration', hoursAndMinutes(minutes));
}

export function formatSeconds(seconds: number): string {
  return t('units.seconds', { value: whole(seconds) });
}

export function formatThrust(kilonewtons: number): string {
  return t('units.aboutKilonewtons', {
    value: formatNumber(rounded(kilonewtons, THRUST_STEP_KN)),
  });
}

export function formatShare(share: number): string {
  return t('units.aboutPercent', { value: whole(share * PERCENT) });
}

export function formatFuelLeft(tonnes: number): string {
  return t('units.aboutTonnes', { value: formatNumber(rounded(tonnes, FUEL_STEP_T)) });
}

export function formatCutoffMass(tonnes: number): string {
  return t('units.aboutTonnes', { value: whole(tonnes) });
}

export function formatCutoffSpeed(kmh: number): string {
  return t('units.aboutKmh', { value: formatNumber(rounded(kmh, CUTOFF_SPEED_STEP_KMH)) });
}

export function formatToSplash(left: number): string {
  const seconds = Math.round(left);
  return seconds <= 0 ? t('units.inWater') : t('units.toSplash', minutesAndSeconds(seconds));
}

export function formatOutcome(outcome: OutcomeReading): string {
  if (outcome.kind === 'miss') {
    const value = formatNumber(rounded(outcome.missKm, MISS_STEP_KM));
    return t('units.outcome.miss', { value });
  }
  if (outcome.kind === 'home') return t('units.outcome.home');
  return t('units.outcome.steep', { value: whole(outcome.angleDeg) });
}

export function formatPush(extraKmh: number): string {
  if (extraKmh === 0) return t('units.push.same');
  const value = formatFixed(Math.abs(extraKmh), TENTHS);
  return t(extraKmh < 0 ? 'units.push.slower' : 'units.push.faster', { value });
}
