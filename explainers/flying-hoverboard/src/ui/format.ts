import { formatFixed, formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { toDegrees } from '@core/math';
import { toKgf, toKmh } from '../model';

const PERCENT = 100;
const CM_PER_M = 100;
const WATTS_PER_KILOWATT = 1000;
const LEVEL_BELOW_DEG = 0.05;
const ONE_DECIMAL = 1;

function whole(value: number): string {
  return formatNumber(Math.round(value));
}

function tenths(value: number): string {
  return formatFixed(value, ONE_DECIMAL);
}

export function formatThrust(thrustN: number, maxThrustN: number): string {
  return t('units.thrustOf', { value: whole(toKgf(thrustN)), max: whole(toKgf(maxThrustN)) });
}

export function formatKgf(kgf: number): string {
  return t('units.kgf', { value: whole(kgf) });
}

export function formatSpread(kgf: number): string {
  return t('units.kgf', { value: tenths(kgf) });
}

export function formatKilowatts(kilowatts: number): string {
  return t('units.kilowatts', { value: whole(kilowatts) });
}

export function formatPower(powerW: number): string {
  return formatKilowatts(powerW / WATTS_PER_KILOWATT);
}

export function formatBattery(share: number, minutes: number): string {
  return t('units.batteryLeft', { percent: whole(share * PERCENT), minutes: tenths(minutes) });
}

export function formatTilt(tiltRad: number): string {
  const degrees = toDegrees(tiltRad);
  if (Math.abs(degrees) < LEVEL_BELOW_DEG) return t('readouts.level');
  const key = degrees > 0 ? 'units.noseDown' : 'units.noseUp';
  return t(key, { value: tenths(Math.abs(degrees)) });
}

export function formatMetres(metres: number): string {
  return t('units.metres', { value: tenths(metres) });
}

export function formatKmh(metresPerSecond: number): string {
  return t('units.kmh', { value: whole(toKmh(metresPerSecond)) });
}

export function formatMetresPerSecond(metresPerSecond: number): string {
  return t('units.metresPerSecond', { value: whole(metresPerSecond) });
}

export function formatPercentMore(percent: number): string {
  return t('units.percentMore', { value: whole(percent) });
}

export function formatCentimetres(metres: number): string {
  return t('units.centimetres', { value: whole(metres * CM_PER_M) });
}

export function formatNewtons(newtons: number): string {
  return t('units.newtons', { value: whole(newtons) });
}

export function formatKilograms(kg: number): string {
  return t('units.kilograms', { value: whole(kg) });
}

export function formatMinutes(minutes: number): string {
  return t('units.minutes', { value: tenths(minutes) });
}

export function formatTimesWeight(ratio: number): string {
  return t('units.timesWeight', { value: tenths(ratio) });
}

export function formatPercent(share: number): string {
  return t('units.percent', { value: whole(share * PERCENT) });
}

export function percentOf(share: number): number {
  return Math.round(share * PERCENT);
}
