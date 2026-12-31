import { formatFixed, formatNumber, formatSigned, formatSignificant } from '@core/format';
import { t } from '@core/i18n';
import type { FrothReading, PieceReading } from '../ids';
import {
  AIR_MPA,
  LEVEL_URAD,
  METRES_PER_KM,
  airSeconds,
  kmhOf,
  minutesOfDay,
  pauseDay,
  towersOf,
} from '../model';
import { dayText } from '../dates';
import { isFountain } from '../state';

const PERCENT = 100;
const CM_PER_M = 100;
const MM_PER_M = 1000;
const SECONDS_PER_MINUTE = 60;
const TWO_DIGITS = 2;
const TENTHS = 1;
const A_TENTH = 0.1;
const HUNDREDTHS = 2;

const OUTPUT_STEP = 10;
const DEPTH_STEP = { deepFrom: 400, deep: 10, shallow: 5 } as const;
const AS_THE_AIR = 1.2;
const NEAR_STEP_M = 10;
const NEAR_BELOW_M = METRES_PER_KM - NEAR_STEP_M / 2;
const TENTHS_BELOW_KM = 9.95;

const ASCII_MINUS = /-/g;
const MINUS = '−';

function rounded(value: number, step = 1): number {
  return Math.round(value / step) * step + 0;
}

function whole(value: number, step?: number): string {
  return formatNumber(rounded(value, step));
}

function withMinus(text: string): string {
  return text.replace(ASCII_MINUS, MINUS);
}

export function tiltText(microradians: number): string {
  return t('units.tilt', { value: withMinus(formatSigned(rounded(microradians), 0)) });
}

export function tiltOfText(microradians: number): string {
  return t('units.tiltOf', { value: whole(microradians), level: formatNumber(LEVEL_URAD) });
}

export function rimText(centimetres: number): string {
  const shown = rounded(centimetres, A_TENTH);
  const digits = shown === 0 ? 0 : TENTHS;
  return t('units.centimetres', { value: withMinus(formatFixed(shown, digits)) });
}

export function dayOutput(minutes: number): string {
  if (minutes > 0) return t('units.dayOver');
  const day = pauseDay(minutes);
  return t('units.day', { day: formatNumber(day), date: dayText(minutesOfDay(day)) });
}

export function heightText(metres: number): string {
  return isFountain(metres) ? t('units.metres', { value: whole(metres) }) : t('units.noFountain');
}

export function outputText(cubicMetres: number): string {
  return t('units.perSecond', { value: whole(cubicMetres, OUTPUT_STEP) });
}

export function hasOutput(cubicMetres: number): boolean {
  return rounded(cubicMetres, OUTPUT_STEP) > 0;
}

export function depthText(metres: number): string {
  const { deepFrom, deep, shallow } = DEPTH_STEP;
  const shown = rounded(metres, metres > deepFrom ? deep : shallow);
  return shown === 0 ? t('units.atVent') : t('units.depth', { value: formatNumber(shown) });
}

export function pressureText({ pressureMpa }: FrothReading): string {
  const times = pressureMpa / AIR_MPA;
  if (times < AS_THE_AIR) return t('units.airPressure');
  return t('units.pressure', { value: formatSignificant(times, TWO_DIGITS) });
}

export function bubblesText({ share }: FrothReading): string {
  return t('units.percent', { value: whole(share * PERCENT) });
}

export function densityText({ densityKgM3 }: FrothReading): string {
  return t('units.density', { value: formatSignificant(densityKgM3, TWO_DIGITS) });
}

export function frothText({ share, torn }: FrothReading): string {
  if (torn) return t('units.froth.torn');
  return t(share > 0 ? 'units.froth.bubbles' : 'units.froth.melt');
}

export function launchText(metresPerSecond: number, metres: number): string {
  if (!isFountain(metres)) return t('units.noFountain');
  return t('units.launch', {
    speed: whole(metresPerSecond),
    kmh: whole(kmhOf(metresPerSecond)),
  });
}

export function towersText(metres: number): string {
  if (!isFountain(metres)) return t('units.none');
  return t('units.towers', { value: formatFixed(towersOf(metres), TENTHS) });
}

export function airText(metresPerSecond: number, metres: number): string {
  if (!isFountain(metres)) return t('units.none');
  return t('units.seconds', { value: whole(airSeconds(metresPerSecond)) });
}

export function pieceText({ kind }: PieceReading): string {
  return t(`units.piece.${kind}`);
}

export function sizeText({ kind, sizeM }: PieceReading): string {
  if (kind === 'hair') {
    return t('units.size.thin', { value: formatFixed(sizeM * MM_PER_M, HUNDREDTHS) });
  }
  return t('units.size.centimetres', { value: formatSignificant(sizeM * CM_PER_M, TWO_DIGITS) });
}

export function landsText({ landsM }: PieceReading): string {
  if (landsM < NEAR_BELOW_M) return t('units.lands.metres', { value: whole(landsM, NEAR_STEP_M) });
  const kilometres = landsM / METRES_PER_KM;
  const value = kilometres < TENTHS_BELOW_KM ? formatFixed(kilometres, TENTHS) : whole(kilometres);
  return t('units.lands.kilometres', { value });
}

export function fallsText({ seconds }: PieceReading): string {
  if (seconds < SECONDS_PER_MINUTE) return t('units.underMinute');
  return t('units.minutes', { value: whole(seconds / SECONDS_PER_MINUTE) });
}
