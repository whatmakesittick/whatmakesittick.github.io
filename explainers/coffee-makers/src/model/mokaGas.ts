import { WATER } from './recipes';

const KELVIN_OFFSET = 273.15;
const KPA_PER_BAR = 100;
const KPA_PER_MPA = 1000;
const ROOM_AIR_KPA = 101.325;
const ROOM_TEMP_K = WATER.roomC + KELVIN_OFFSET;
const IF97_N = [
  0.11670521452767e4, -0.72421316703206e6, -0.17073846940092e2, 0.1202082470247e5,
  -0.32325550322333e7, 0.1491510861353e2, -0.48232657361591e4, 0.40511340542057e6,
  -0.23855557567849, 0.65017534844798e3,
] as const;
const QUARTIC = 4;
const DOUBLE = 2;

export interface MokaGas {
  vapourBar: number;
  airBar: number;
  totalBar: number;
  pushBar: number;
}

export function saturationKpa(tempC: number): number {
  const [n1, n2, n3, n4, n5, n6, n7, n8, n9, n10] = IF97_N;
  const kelvin = tempC + KELVIN_OFFSET;
  const theta = kelvin + n9 / (kelvin - n10);
  const a = theta ** 2 + n1 * theta + n2;
  const b = n3 * theta ** 2 + n4 * theta + n5;
  const c = n6 * theta ** 2 + n7 * theta + n8;
  const megapascal = ((DOUBLE * c) / (-b + Math.sqrt(b ** 2 - QUARTIC * a * c))) ** QUARTIC;
  return megapascal * KPA_PER_MPA;
}

export function trappedAirKpa(tempC: number): number {
  const dryAirKpa = ROOM_AIR_KPA - saturationKpa(WATER.roomC);
  return (dryAirKpa * (tempC + KELVIN_OFFSET)) / ROOM_TEMP_K;
}

export function mokaGasAt(tempC: number): MokaGas {
  const vapourBar = saturationKpa(tempC) / KPA_PER_BAR;
  const airBar = trappedAirKpa(tempC) / KPA_PER_BAR;
  const totalBar = vapourBar + airBar;
  return { vapourBar, airBar, totalBar, pushBar: totalBar - WATER.atmosphereBar };
}
