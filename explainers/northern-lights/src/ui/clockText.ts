import { currentLanguage, t } from '@core/i18n';
import { MOMENT_UNITS, SNAP_CLOCK_S, secondsAt } from '../model';

const TIME = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' } as const;
const WITH_SECONDS = { ...TIME, second: '2-digit' } as const;
const EXACT_UNITS = { from: 20, to: 52 } as const;
const MIDNIGHT_MS = Date.UTC(2008, 1, 25);
const SECOND_MS = 1000;
const NO_BREAK_SPACE = '\u00a0';
const formats = new Map<string, Intl.DateTimeFormat>();

function formatOf(exact: boolean): Intl.DateTimeFormat {
  const language = currentLanguage();
  const cacheKey = `${language} ${exact}`;
  const cached = formats.get(cacheKey);
  if (cached) return cached;
  const format = new Intl.DateTimeFormat(language, exact ? WITH_SECONDS : TIME);
  formats.set(cacheKey, format);
  return format;
}

export function clockTime(unit: number): string {
  const exact = unit >= EXACT_UNITS.from && unit <= EXACT_UNITS.to;
  const seconds = Math.round(SNAP_CLOCK_S + secondsAt(unit));
  return formatOf(exact).format(MIDNIGHT_MS + seconds * SECOND_MS);
}

export function clockText(unit: number): string {
  return t('units.clock', { time: clockTime(unit) });
}

export function steadyClockText(unit: number): string {
  return clockText(unit).padEnd(clockText(MOMENT_UNITS.snap).length, NO_BREAK_SPACE);
}
