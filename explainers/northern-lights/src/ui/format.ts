import { formatCompact, formatFixed, formatNumber } from '@core/format';
import { t } from '@core/i18n';
import type { Outlook } from '../model';
import { secondsAt } from '../model';
import { isSouth } from '../state/derived';
import type { MomentSource } from '../state/derived';

const MINUTE_S = 60;
const TWO_DIGITS = 2;
const NANOTESLA_STEP = 10;
const SHIELD_STEP_KM = 1000;
const NEAR_STEP_KM = 10;
const FAR_STEP_KM = 100;
const FAR_FROM_KM = 1000;
const SLOW_STEP_KMS = 100;
const FAST_STEP_KMS = 1000;
const FAST_FROM_KMS = 20_000;
const FIGURES_OF_THE_AIR = 2;
const HYPHEN = '-';
const MINUS = '−';

function rounded(value: number, step = 1): number {
  return Math.round(value / step) * step;
}

function minutesAndSeconds(seconds: number): Record<'minutes' | 'seconds', string> {
  return {
    minutes: formatNumber(Math.floor(seconds / MINUTE_S)),
    seconds: String(seconds % MINUTE_S).padStart(TWO_DIGITS, '0'),
  };
}

export function sinceText(state: MomentSource): string {
  if (!isSouth(state)) return t('units.noSnap');
  const seconds = Math.round(secondsAt(state.phase));
  return t(seconds < 0 ? 'units.before' : 'units.after', minutesAndSeconds(Math.abs(seconds)));
}

export function nanoteslaText(nanotesla: number): string {
  const value = formatNumber(rounded(nanotesla, NANOTESLA_STEP)).replace(HYPHEN, MINUS);
  return t('units.nanotesla', { value });
}

export function kilometresText(kilometres: number, step = 1): string {
  return t('units.kilometres', { value: formatNumber(rounded(kilometres, step)) });
}

export function shieldText(kilometres: number): string {
  return kilometresText(kilometres, SHIELD_STEP_KM);
}

export function degreesText(degrees: number, key = 'units.degrees'): string {
  return t(key, { value: formatNumber(rounded(degrees)) });
}

export function windSpeedText(kms: number): string {
  return t('units.kilometresPerSecond', { value: formatNumber(kms) });
}

export function electronSpeedText(kms: number): string {
  return windSpeedText(rounded(kms, kms < FAST_FROM_KMS ? SLOW_STEP_KMS : FAST_STEP_KMS));
}

export function energyText(keV: number): string {
  return t('units.kiloelectronvolts', { value: formatNumber(keV) });
}

export function thinnerText(times: number): string {
  return t('units.thinner', { value: formatCompact(times, FIGURES_OF_THE_AIR) });
}

export function daysText(days: number): string {
  return t('units.days', { value: formatFixed(days, 1) });
}

export function minutesText(minutes: number): string {
  return t('units.minutes', { value: formatNumber(rounded(minutes)) });
}

export function secondsText(seconds: number): string {
  return t('units.seconds', { value: formatNumber(seconds) });
}

export function kpText(kp: number): string {
  return t('units.kp', { value: formatNumber(kp) });
}

export function magneticText(degrees: number): string {
  return degreesText(degrees, 'units.magneticLatitude');
}

export function ringDistanceText({ distanceKm }: Outlook): string {
  if (distanceKm === 0) return t('units.underRing');
  return kilometresText(distanceKm, distanceKm < FAR_FROM_KM ? NEAR_STEP_KM : FAR_STEP_KM);
}

export function ringAngleText({ verdict, angleDeg }: Outlook): string {
  if (verdict === 'overhead') return t('units.overhead');
  if (verdict === 'none') return t('units.belowHorizon');
  return verdict === 'red' ? degreesText(angleDeg, 'units.redUpTo') : degreesText(angleDeg);
}
