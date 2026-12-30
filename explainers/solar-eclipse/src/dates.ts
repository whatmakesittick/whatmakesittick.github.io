import { currentLanguage } from '@core/i18n';
import type { EventId } from './ids';
import { EVENTS } from './model';

const TIME = { minute: '2-digit', hourCycle: 'h23' } as const;

const STYLES = {
  hourAndMinute: { ...TIME, hour: 'numeric' },
  hourToSecond: { ...TIME, hour: 'numeric', second: '2-digit' },
  worldTime: { ...TIME, hour: '2-digit' },
  day: { day: 'numeric', month: 'long' },
  dayOfYear: { day: 'numeric', month: 'long', year: 'numeric' },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

type Style = keyof typeof STYLES;

const BRITISH = 'en-GB';
const HOUR_S = 3600;
const SECOND_MS = 1000;
const NOON_S = 12 * HOUR_S;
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

function write(event: EventId, seconds: number, style: Style): string {
  const [year, month, day] = EVENTS[event].date;
  return formatOf(style).format(Date.UTC(year, month - 1, day) + seconds * SECOND_MS);
}

export function worldTime(event: EventId, ut: number): string {
  return write(event, ut, 'worldTime');
}

export function placeTime(event: EventId, ut: number, hoursAhead: number): string {
  return write(event, ut + hoursAhead * HOUR_S, 'hourAndMinute');
}

export function exactPlaceTime(event: EventId, ut: number, hoursAhead: number): string {
  return write(event, ut + hoursAhead * HOUR_S, 'hourToSecond');
}

export function dayText(event: EventId, ut: number = NOON_S): string {
  return write(event, ut, 'day');
}

export function dayOfYearText(event: EventId, ut: number = NOON_S): string {
  return write(event, ut, 'dayOfYear');
}
