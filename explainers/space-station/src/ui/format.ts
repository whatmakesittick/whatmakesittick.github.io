import { formatNumber } from '@core/format';
import { t } from '@core/i18n';
import type { ClockReading, OrbitReading } from '../ids';

const HYPHEN_MINUS = '-';
const MINUS_SIGN = '−';
const MINUTES_PER_HOUR = 60;
const MINUTE_DIGITS = 2;
const POWER_STEP_KW = 5;
const LEAST_MINUTES = 1;

const DESIGN_LIMIT_KW = 40;

function whole(value: number): string {
  return formatNumber(Math.round(value) || 0).replace(HYPHEN_MINUS, MINUS_SIGN);
}

function timeOutside(minutes: number): { hours: string; minutes: string } {
  const total = Math.floor(minutes);
  return {
    hours: whole(Math.floor(total / MINUTES_PER_HOUR)),
    minutes: String(total % MINUTES_PER_HOUR).padStart(MINUTE_DIGITS, '0'),
  };
}

export function formatClock({ kind, minutes, day, outside }: ClockReading): string {
  switch (kind) {
    case 'before':
      return t('units.notYet');
    case 'minutes':
      return t('units.minutes', { value: whole(Math.floor(minutes)) });
    case 'hours':
      return t('units.hours', { value: whole(Math.floor(minutes / MINUTES_PER_HOUR)) });
    case 'walk':
      return t('units.walk', { day: whole(day), ...timeOutside(outside) });
    case 'day':
      return t('units.day', { day: whole(day) });
  }
}

export function formatLight({ isDay, minutesToChange }: OrbitReading): string {
  const value = whole(Math.max(LEAST_MINUTES, minutesToChange));
  return t(isDay ? 'units.nightIn' : 'units.sunriseIn', { value });
}

export function formatKilowatts(kilowatts: number): string {
  return t('units.kilowatts', { value: whole(kilowatts) });
}

export function formatPossible(kilowatts: number): string {
  return t('units.possible', { value: whole(kilowatts) });
}

export function formatDegrees(celsius: number): string {
  return t('units.degrees', { value: whole(celsius) });
}

export function roundPower(kilowatts: number): number {
  return Math.round(kilowatts / POWER_STEP_KW) * POWER_STEP_KW;
}

export function formatWingPower(kilowatts: number): string {
  return formatKilowatts(roundPower(kilowatts));
}

export function formatWingNet(kilowatts: number): string {
  const rounded = roundPower(kilowatts);
  if (rounded <= DESIGN_LIMIT_KW) return formatKilowatts(rounded);
  return t('units.theory', { value: whole(rounded) });
}
