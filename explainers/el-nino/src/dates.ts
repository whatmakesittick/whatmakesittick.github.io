import { currentLanguage } from '@core/i18n';
import { FIRST_YEAR, calendarAt } from './model/calendar';

const DATE_STYLES = {
  short: { month: 'short', year: 'numeric' },
  long: { month: 'long', year: 'numeric' },
  monthOnly: { month: 'long' },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

type DateStyle = keyof typeof DATE_STYLES;

const MID_MONTH = 15;
const formats = new Map<string, Intl.DateTimeFormat>();

function formatOf(style: DateStyle): Intl.DateTimeFormat {
  const language = currentLanguage();
  const cacheKey = `${language}:${style}`;
  const cached = formats.get(cacheKey);
  if (cached) return cached;
  const format = new Intl.DateTimeFormat(language, { ...DATE_STYLES[style], timeZone: 'UTC' });
  formats.set(cacheKey, format);
  return format;
}

function write(phase: number, style: DateStyle): string {
  const { year, month } = calendarAt(phase);
  return formatOf(style).format(Date.UTC(FIRST_YEAR + year, month, MID_MONTH));
}

export const shortDate = (phase: number): string => write(phase, 'short');
export const longDate = (phase: number): string => write(phase, 'long');
export const monthName = (phase: number): string => write(phase, 'monthOnly');
