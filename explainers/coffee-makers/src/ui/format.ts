import { formatFixed, formatNumber } from '@core/format';
import { t } from '@core/i18n';

const SECONDS_PER_MINUTE = 60;
const PAD = 2;
const BAR_DIGITS = 1;
const BAR_PRECISE_DIGITS = 2;
const FLOW_DIGITS = 1;
const MINUTE_DIGITS = 1;

export function formatClock(seconds: number): string {
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / SECONDS_PER_MINUTE);
  return `${minutes}:${String(whole % SECONDS_PER_MINUTE).padStart(PAD, '0')}`;
}

export function formatBar(bar: number): string {
  return t('format.bar', { bar: formatFixed(bar, BAR_DIGITS) });
}

export function formatBarTwo(bar: number): string {
  return t('format.barTwo', { bar: formatFixed(bar, BAR_PRECISE_DIGITS) });
}

export function formatCelsius(celsius: number): string {
  return t('format.celsius', { celsius: formatNumber(Math.round(celsius)) });
}

export function formatMl(ml: number): string {
  return t('format.ml', { ml: formatNumber(Math.round(ml)) });
}

export function formatGramsPerSecond(grams: number): string {
  return t('format.gramsPerSecond', { grams: formatFixed(grams, FLOW_DIGITS) });
}

export function formatSeconds(seconds: number): string {
  return t('format.seconds', { seconds: formatNumber(Math.round(seconds)) });
}

export function formatMinutes(minutes: number): string {
  return t('format.minutes', { minutes: formatFixed(minutes, MINUTE_DIGITS) });
}

export function formatWatts(watts: number): string {
  return t('format.watts', { watts: formatNumber(Math.round(watts)) });
}

export function formatMicrometres(um: number): string {
  return t('format.micrometres', { um: formatNumber(Math.round(um)) });
}
