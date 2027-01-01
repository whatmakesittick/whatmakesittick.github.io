import { currentLanguage } from '@core/i18n';
import { HAWAII_OFFSET_MINUTES, START_UTC_MS } from './model';

const STYLES = {
  day: { day: 'numeric', month: 'long' },
  dayShort: { day: 'numeric', month: 'short' },
  time: { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

type Style = keyof typeof STYLES;

const BRITISH = 'en-GB';
const MINUTE_MS = 60_000;
const HALF_A_SECOND = 1 / 120;
const formats = new Map<string, Intl.DateTimeFormat>();

function formatOf(style: Style): Intl.DateTimeFormat {
  const language = currentLanguage();
  const cacheKey = `${language} ${style}`;
  const cached = formats.get(cacheKey);
  if (cached) return cached;
  const locale = language === 'en' ? BRITISH : language;
  const format = new Intl.DateTimeFormat(locale, { ...STYLES[style], timeZone: 'UTC' });
  formats.set(cacheKey, format);
  return format;
}

function write(minutes: number, style: Style): string {
  const clock = HAWAII_OFFSET_MINUTES + minutes + HALF_A_SECOND;
  return formatOf(style).format(START_UTC_MS + clock * MINUTE_MS);
}

export function dayText(minutes: number): string {
  return write(minutes, 'day');
}

export function shortDayText(minutes: number): string {
  return write(minutes, 'dayShort');
}

export function timeText(minutes: number): string {
  return write(minutes, 'time');
}
