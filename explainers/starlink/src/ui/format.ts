import { formatFixed, formatNumber } from '@core/format';
import { t } from '@core/i18n';
import type { Choices } from '../model/schedule';

const TENTHS = 1;
const PERCENT = 100;
const PERCENT_STEP = 5;
const WHOLE_MS_FROM = 100;
const FEWEST = { roundFrom: 100, step: 10 } as const;
const IN_VIEW = { least: 1, roundFrom: 7.5, step: 5 } as const;

export function rounded(value: number, step = 1): number {
  return Math.round(value / step) * step;
}

export function formatMs(milliseconds: number): string {
  return t('units.ms', { value: formatFixed(milliseconds, TENTHS) });
}

export function formatUpDown(milliseconds: number): string {
  if (milliseconds < WHOLE_MS_FROM) return formatMs(milliseconds);
  return t('units.ms', { value: formatNumber(Math.round(milliseconds)) });
}

export function formatAboutMs(milliseconds: number): string {
  return t('units.aboutMs', { value: formatNumber(Math.round(milliseconds)) });
}

export function formatKilometres(kilometres: number, step = 1): string {
  return t('units.kilometres', { value: formatNumber(rounded(kilometres, step)) });
}

export function formatAboutKilometres(kilometres: number, step: number): string {
  return t('units.aboutKilometres', { value: formatNumber(rounded(kilometres, step)) });
}

export function formatDegrees(degrees: number): string {
  return t('units.degrees', { value: formatNumber(Math.round(degrees)) });
}

export function formatBeamWidth(degrees: number): string {
  return t('units.aboutDegrees', { value: formatFixed(degrees, TENTHS) });
}

export function formatStrength(share: number): string {
  return t('units.aboutPercent', { value: formatNumber(rounded(share * PERCENT, PERCENT_STEP)) });
}

export function formatDelay(picoseconds: number): string {
  return t('units.trillionths', { value: formatNumber(Math.round(picoseconds)) });
}

export function formatSeconds(seconds: number): string {
  return t('units.seconds', { value: formatNumber(seconds) });
}

export function formatFewest(count: number): string {
  const { roundFrom, step } = FEWEST;
  const shown = count < roundFrom ? count : rounded(count, step);
  return t('units.atLeast', { value: formatNumber(shown) });
}

export function formatChoices({ changed, total }: Choices): string {
  return t('units.changes', { changed: formatNumber(changed), total: formatNumber(total) });
}

export function formatInView(satellites: number): string {
  if (satellites === 0) return t('units.never');
  const { least, roundFrom, step } = IN_VIEW;
  if (satellites < least) return t('units.mostlyNone');
  const shown = satellites < roundFrom ? rounded(satellites) : rounded(satellites, step);
  return t('units.about', { value: formatNumber(shown) });
}
