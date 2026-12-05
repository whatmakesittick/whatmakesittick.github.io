import { formatFixed, formatNumber } from '@core/format';
import { t } from '@core/i18n';

const SECONDS_PER_MINUTE = 60;
const ATM_DECIMAL_LIMIT = 10;
const PERCENT_DECIMAL_LIMIT = 10;
const MILLISECONDS_PER_SECOND = 1000;
const SECONDS_DIGITS = 2;
const FACTOR_DIGITS = 2;
const PAD = 2;

function unit(key: string, value: string): string {
  return t(`units.${key}`, { value });
}

export function formatFactor(factor: number): string {
  return Number.isInteger(factor) ? formatNumber(factor) : formatFixed(factor, FACTOR_DIGITS);
}

export function formatMeters(meters: number): string {
  return unit('meters', formatNumber(Math.round(meters)));
}

export function formatAtm(atm: number): string {
  const text = atm < ATM_DECIMAL_LIMIT ? formatFixed(atm, 1) : formatNumber(Math.round(atm));
  return unit('atm', text);
}

export function formatPercent(percent: number, fractionDigits = 0): string {
  return unit('percent', formatFixed(percent, fractionDigits));
}

export function formatShare(share: number): string {
  return formatPercent(share * 100);
}

export function formatAirShare(share: number): string {
  const percent = share * 100;
  return formatPercent(percent, percent < PERCENT_DECIMAL_LIMIT ? 1 : 0);
}

export function formatLight(share: number): string {
  const percent = share * 100;
  return formatPercent(percent, percent < PERCENT_DECIMAL_LIMIT ? 1 : 0);
}

export function formatMlPerKg(value: number): string {
  return unit('mlPerKg', formatNumber(Math.round(value)));
}

export function formatClock(seconds: number): string {
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / SECONDS_PER_MINUTE);
  return `${minutes}:${String(whole % SECONDS_PER_MINUTE).padStart(PAD, '0')}`;
}

export function formatDiveTime(seconds: number): string {
  const whole = Math.floor(seconds);
  return t('units.minutesSeconds', {
    minutes: formatNumber(Math.floor(whole / SECONDS_PER_MINUTE)),
    seconds: String(whole % SECONDS_PER_MINUTE).padStart(PAD, '0'),
  });
}

export function formatDuration(seconds: number): string {
  if (seconds < 1) {
    return t('units.milliseconds', {
      value: formatNumber(Math.round(seconds * MILLISECONDS_PER_SECOND)),
    });
  }
  return t('units.seconds', { value: formatFixed(seconds, SECONDS_DIGITS) });
}
