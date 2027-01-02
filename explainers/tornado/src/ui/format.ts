import { formatFixed, formatNumber } from '@core/format';
import { t } from '@core/i18n';
import type { BeamReading, RecordId, RingReading, TornadoReading } from '../ids';
import { degreeOf, efStepOf, pushKgPerM2 } from '../model/damage';
import { baseOf } from '../model/funnel';
import { METRES_PER_KM, kmhOf } from '../model/scale';
import { stormKindOf } from '../model/storm';
import { swirlKindOf } from '../model/vortex';

const SECONDS_PER_MINUTE = 60;
const MINUTES_FROM_S = 90;
const TENTHS = 1;
const HARDLY_THERE = 0.5;

const STEP = {
  windKmh: 10,
  shearKmh: 5,
  widthM: 5,
  baseM: 50,
  tipM: 10,
  pushKg: 5,
  beamM: 10,
} as const;

const RIDE_STEPS = [
  { belowM: 20, stepM: 1 },
  { belowM: 200, stepM: 5 },
  { belowM: METRES_PER_KM, stepM: 20 },
] as const;

function rounded(value: number, step = 1): number {
  return Math.round(value / step) * step;
}

function whole(value: number, step?: number): string {
  return formatNumber(rounded(value, step));
}

function metresOrKilometres(metres: number, stepM: number): string {
  const shown = rounded(metres, stepM);
  if (shown < METRES_PER_KM) return t('units.aboutMetres', { value: formatNumber(shown) });
  return t('units.aboutKilometres', { value: formatFixed(metres / METRES_PER_KM, TENTHS) });
}

export function metresText(metres: number): string {
  return t('units.metres', { value: whole(metres) });
}

export function windText(metresPerSecond: number): string {
  return t('units.aboutKmh', { value: whole(kmhOf(metresPerSecond), STEP.windKmh) });
}

export function gustText(kilometresPerHour: number): string {
  return t('units.kmh', { value: whole(kilometresPerHour) });
}

export function widthText(metres: number): string {
  if (metres <= 0) return t('units.none');
  return t('units.aboutMetres', { value: whole(metres, STEP.widthM) });
}

export function shearText(metresPerSecond: number): string {
  return t('units.shear', {
    speed: whole(metresPerSecond),
    kmh: whole(kmhOf(metresPerSecond), STEP.shearKmh),
  });
}

export function stormText(row: 'name' | 'rain' | 'life', shearMs: number): string {
  return t(`units.storm.${stormKindOf(shearMs)}.${row}`);
}

export function ringText(radiusM: number): string {
  return t('units.fromCentre', { value: whole(radiusM) });
}

export function turnText({ turnSeconds }: RingReading): string {
  if (turnSeconds < MINUTES_FROM_S) return t('units.aboutSeconds', { value: whole(turnSeconds) });
  return t('units.aboutMinutes', { value: whole(turnSeconds / SECONDS_PER_MINUTE) });
}

export function spreadText(degrees: number): string {
  return t('units.degrees', { value: formatNumber(degrees) });
}

export function baseText(spreadC: number): string {
  return t('units.aboutMetres', { value: whole(baseOf(spreadC), STEP.baseM) });
}

export function tipText({ tipM, body }: Pick<TornadoReading, 'tipM' | 'body'>): string {
  if (body < HARDLY_THERE) return t('units.none');
  if (tipM <= 0) return t('units.funnel.ground');
  return t('units.funnel.hangs', { value: whole(Math.max(tipM, STEP.tipM), STEP.tipM) });
}

export function sameWindText(metresPerSecond: number): string {
  return t('units.sameWind', { value: whole(kmhOf(metresPerSecond), STEP.windKmh) });
}

export function swirlText(row: 'name' | 'middle' | 'width', swirl: number): string {
  return t(`units.swirl.${swirlKindOf(swirl)}.${row}`);
}

export function recordText(row: 'width' | 'wind' | 'rating', record: RecordId): string {
  return t(`units.record.${record}.${row}`);
}

export function stepText(gustKmh: number): string {
  const step = efStepOf(gustKmh);
  return step === null ? t('units.step.none') : t('units.step.ef', { step: formatNumber(step) });
}

export function damageText(gustKmh: number): string {
  return t(`units.damage.d${degreeOf(gustKmh)}`);
}

export function pushText(gustKmh: number): string {
  return t('units.push', { value: whole(pushKgPerM2(gustKmh), STEP.pushKg) });
}

export function distanceText(kilometres: number): string {
  return t('units.kilometres', { value: whole(kilometres) });
}

export function beamHeightText({ centreM }: BeamReading): string {
  return metresOrKilometres(centreM, STEP.beamM);
}

export function beamWidthText({ widthM }: BeamReading): string {
  return metresOrKilometres(widthM, STEP.beamM);
}

export function sightText({ sight }: BeamReading): string {
  return t(`units.sight.${sight}`);
}

export function rideHeightText(metres: number): string {
  const { stepM } = RIDE_STEPS.find(({ belowM }) => metres < belowM) ?? RIDE_STEPS[2];
  return t('ride.height', { value: metresOrKilometres(metres, stepM) });
}

export function rideWindText(metresPerSecond: number): string {
  return t('ride.wind', { value: windText(metresPerSecond) });
}
