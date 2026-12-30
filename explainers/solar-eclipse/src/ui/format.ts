import { formatFixed, formatNumber } from '@core/format';
import { t } from '@core/i18n';
import type { BestView } from '../model';

const PERCENT = 100;
const MINUTE = 60;
const TENTHS = 1;
const HUNDREDTHS = 2;
const TENTHS_FROM_PERCENT = 99;
const MOST_WHOLE_PERCENT = 98;
const MOST_PARTIAL_PERCENT = 99.9;
const LEAST_LIGHT_PERCENT = 0.01;
const MINUTES_ONLY_FROM_S = 600;
const FAST_FROM_KMH = 10_000;
const SLOW_STEP_KMH = 100;
const FAST_STEP_KMH = 1000;
const MISS_STEP_KM = 100;
const WIDTH_STEP_KM = 5;
const DISTANCE_STEP_KM = 1000;
const SAME_SIZE = 0.0025;
const SHUTTERS = [
  '1/1000',
  '1/500',
  '1/250',
  '1/125',
  '1/60',
  '1/30',
  '1/15',
  '1/8',
  '1/4',
  '1/2',
  '1',
] as const;

export function rounded(value: number, step = 1): number {
  return Math.round(value / step) * step;
}

function percentOf(value: string): string {
  return t('units.percent', { value });
}

function partOfTheSun(percent: number): string {
  if (percent < TENTHS_FROM_PERCENT) {
    return formatNumber(Math.min(Math.round(percent), MOST_WHOLE_PERCENT));
  }
  const tenths = Math.floor(percent * 10) / 10;
  return formatFixed(Math.min(tenths, MOST_PARTIAL_PERCENT), TENTHS);
}

export function percentText(share: number, whole: boolean): string {
  return percentOf(whole ? formatNumber(PERCENT) : partOfTheSun(share * PERCENT));
}

export function lightText(share: number): string {
  const percent = share * PERCENT;
  if (percent >= 10) return percentOf(formatNumber(Math.round(percent)));
  if (percent >= 0.1) return percentOf(formatFixed(percent, TENTHS));
  if (percent >= LEAST_LIGHT_PERCENT) return percentOf(formatFixed(percent, HUNDREDTHS));
  return t('units.almostNone');
}

export function kilometresText(kilometres: number): string {
  return t('units.kilometres', { value: formatNumber(kilometres) });
}

export function speedText(kmh: number | null): string {
  if (kmh === null) return t('units.offEarth');
  const step = kmh < FAST_FROM_KMH ? SLOW_STEP_KMH : FAST_STEP_KMH;
  return t('units.kmh', { value: formatNumber(rounded(kmh, step)) });
}

function minutesAndSeconds(seconds: number): Record<'minutes' | 'seconds', string> {
  const whole = Math.round(seconds);
  return {
    minutes: formatNumber(Math.floor(whole / MINUTE)),
    seconds: formatNumber(whole % MINUTE),
  };
}

export function lastsText(seconds: number): string {
  return seconds > 0 ? t('units.lasts', minutesAndSeconds(seconds)) : t('units.neverDark');
}

export function timeLeftText(seconds: number): string {
  if (seconds >= MINUTES_ONLY_FROM_S) {
    return t('units.minutesOnly', { minutes: formatNumber(Math.round(seconds / MINUTE)) });
  }
  const whole = Math.round(seconds);
  if (whole >= MINUTE) return t('units.minutes', minutesAndSeconds(whole));
  return t('units.seconds', { seconds: formatNumber(whole) });
}

export function sizeText(ratio: number): string {
  const apart = Math.abs(ratio - 1);
  if (apart < SAME_SIZE) return t('units.size.same');
  const percent = apart * PERCENT;
  const text = percent < 1 ? formatFixed(percent, TENTHS) : formatNumber(Math.round(percent));
  return t(ratio > 1 ? 'units.size.wider' : 'units.size.narrower', { percent: text });
}

export function outcomeText(ratio: number): string {
  if (Math.abs(ratio - 1) < SAME_SIZE) return t('units.outcome.fit');
  return t(ratio > 1 ? 'units.outcome.total' : 'units.outcome.ring');
}

export function missText(kilometres: number): string {
  const value = formatNumber(rounded(Math.abs(kilometres), MISS_STEP_KM));
  return t(kilometres > 0 ? 'units.miss.above' : 'units.miss.below', { value });
}

export function heightText({ altitudeDeg, sunIsUp }: BestView): string {
  if (!sunIsUp) return t('units.sunDown');
  return t('units.degrees', { value: formatNumber(Math.round(altitudeDeg)) });
}

function aboutKilometres(kilometres: number, step: number): string {
  return t('units.aboutKilometres', { value: formatNumber(rounded(kilometres, step)) });
}

export function widthText(kilometres: number): string {
  return aboutKilometres(kilometres, WIDTH_STEP_KM);
}

export function moonDistanceText(kilometres: number): string {
  return aboutKilometres(kilometres, DISTANCE_STEP_KM);
}

export function aboutSpeedText(kmh: number): string {
  return t('units.aboutKmh', { value: formatNumber(rounded(kmh, SLOW_STEP_KMH)) });
}

export function exposureText(step: number): string {
  return t('units.exposure', { value: SHUTTERS[step] });
}
