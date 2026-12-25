import { clamp, lerp, smoothstep } from '@core/math';
import type { OceanChoices, OceanReading, PulseReading, RunId } from '../ids';
import {
  BOX_SEASON_SHARE,
  COAST_SEASON_SHARE,
  COOLING_SHARE,
  DEEPENING_SHARE,
  GAUGE_E,
  NORMAL_DEPTH_M,
  NORMAL_SURFACE_C,
  SHOALING_SHARE,
  TRADE_SHARE,
  WARMING_SHARE,
  WEST_SHARE,
  boxMean,
  meanOf,
} from './profiles';
import { SNAP_FROM } from './calendar';
import { EVENT_RECORD, LA_NINA_RECORD, normalBoxAt } from './records';
import type { YearRecord } from './records';
import {
  EAST_EDGE_E,
  KM_PER_DEGREE,
  SAMPLE_COUNT,
  SAMPLE_LONS,
  WEST_EDGE_E,
  sampleAt,
} from './scale';
import { WARM_POOL_C, waterTemperature } from './water';
import {
  FLOAT_HOMES_E,
  PULSES,
  PULSE_HALF_WIDTH_DEG,
  KELVIN_DEG_PER_MONTH,
  bump,
  burstWind,
  createPulses,
  floatLon,
  pulseArrival,
  pulseShape,
  writeBurst,
  writePulses,
} from './waves';
import {
  LEVEL_CM_PER_LAYER_METRE,
  NORMAL_TRADE_MS,
  WAVE_LEVEL_CM_PER_METRE,
  tiltForWind,
} from './wind';

export const NORMAL_EAST_DEPTH_M = 58;

const DEEPER_M_PER_HEAT = 28;
const SHALLOWER_M_PER_HEAT = 12;
const WARMER_C_PER_M = 0.033;
const COOLER_C_PER_M = 0.055;
const SHALLOWEST_M = 3;
const WARMEST_C = 30;
const COAST_E = 275;
const RISING_FROM_M = 50;
const WAVE_BLUR_MONTHS = 0.9;
const DEEPENING_FROM_E = 160;

const COAST_SEASON = { amplitudeC: 2.9, warmestMonth: 2.5, months: 12 } as const;
const COLD_PATCH = { lonE: 235, halfWidthDeg: 13, peakC: 9, full: 17.5, holds: 18, gone: 21 };
const STORMS = {
  homeE: 132,
  awayE: 206,
  laNinaE: 124,
  homeHalfWidth: 30,
  awayHalfWidth: 40,
  awayC: 2.2,
  coolC: 1.5,
  usualTopKm: 15,
  strongTopKm: 16.5,
} as const;
const INFLOW = { peakMs: 2.6, reachDeg: 55 } as const;
const RISE = { least: 0.25, most: 1.2 } as const;
const COAST_RAIN_C = { from: 25.4, to: 28 } as const;
const ISLAND_RAIN_LOST = 0.65;
const FISH = {
  leavesFromM: 45,
  leavesToM: 110,
  fewest: 0.13,
  topM: 15,
  perLayerMetre: 0.45,
} as const;

const NORMAL_BOX_MEAN_C = boxMean(NORMAL_SURFACE_C);
const NORMAL_DEPTH_MEAN_M = meanOf(NORMAL_DEPTH_M);
const NORMAL_TILT_M = tiltForWind(NORMAL_TRADE_MS);
const COLD_PATCH_SHARE = Float32Array.from(SAMPLE_LONS, (lonE) =>
  bump((lonE - COLD_PATCH.lonE) / COLD_PATCH.halfWidthDeg),
);
const COLD_PATCH_BOX = boxMean(COLD_PATCH_SHARE);

interface Drivers {
  readonly month: number;
  readonly anomalyC: number;
  readonly coldPatchC: number;
  readonly tradeMs: number;
  readonly eastDeeperM: number;
  readonly westRiseM: number;
  readonly tiltM: number;
}

export function runOf({ year, waves, wind }: OceanChoices): RunId {
  if (wind !== null) return 'wind';
  if (year === 'normal') return 'normal';
  if (year === 'la-nina') return 'laNina';
  return waves === 'one' ? 'oneWave' : 'event';
}

export function fittedEastDepth(heatC: number): number {
  const slope = heatC > 0 ? DEEPER_M_PER_HEAT : SHALLOWER_M_PER_HEAT;
  return NORMAL_EAST_DEPTH_M + slope * heatC;
}

function wavesInMonthlyMean(run: RunId, month: number): number {
  const width = PULSE_HALF_WIDTH_DEG / KELVIN_DEG_PER_MONTH / WAVE_BLUR_MONTHS;
  return PULSES[run]
    .filter(({ kind }) => kind === 'kelvin')
    .reduce((sum, pulse) => {
      const since = month - pulseArrival(pulse, GAUGE_E);
      return sum + pulse.amplitudeM * width * bump(since / WAVE_BLUR_MONTHS);
    }, 0);
}

function coldPatchAt(month: number): number {
  const { peakC, full, holds, gone } = COLD_PATCH;
  return peakC * smoothstep(month, SNAP_FROM, full) * (1 - smoothstep(month, holds, gone));
}

function steadyDrivers(month: number, tradeMs: number): Drivers {
  return {
    month,
    anomalyC: 0,
    coldPatchC: 0,
    tradeMs,
    eastDeeperM: 0,
    westRiseM: 0,
    tiltM: tiltForWind(tradeMs),
  };
}

function yearDrivers(month: number, run: RunId, record: YearRecord): Drivers {
  const fitted = fittedEastDepth(record.heatC(month)) - NORMAL_EAST_DEPTH_M;
  return {
    month,
    anomalyC: record.anomalyC(month),
    coldPatchC: run === 'event' ? coldPatchAt(month) : 0,
    tradeMs: record.tradeMs(month),
    eastDeeperM: fitted - wavesInMonthlyMean(run, month),
    westRiseM: record.westRiseM(month),
    tiltM: NORMAL_TILT_M,
  };
}

function windDrivers(month: number, tradeMs: number): Drivers {
  const steady = steadyDrivers(month, tradeMs);
  const deeper = steadyDepth(sampleAt(NORMAL_DEPTH_M, GAUGE_E), steady.tiltM) - NORMAL_EAST_DEPTH_M;
  return { ...steady, anomalyC: deeper * (deeper > 0 ? WARMER_C_PER_M : COOLER_C_PER_M) };
}

function driversOf(run: RunId, month: number, wind: number | null): Drivers {
  switch (run) {
    case 'event':
      return yearDrivers(month, run, EVENT_RECORD);
    case 'laNina':
      return yearDrivers(month, run, LA_NINA_RECORD);
    case 'wind':
      return windDrivers(month, wind ?? NORMAL_TRADE_MS);
    default:
      return steadyDrivers(month, NORMAL_TRADE_MS);
  }
}

function steadyDepth(normalM: number, tiltM: number): number {
  return NORMAL_DEPTH_MEAN_M + ((normalM - NORMAL_DEPTH_MEAN_M) * tiltM) / NORMAL_TILT_M;
}

function backgroundDepth(index: number, drivers: Drivers): number {
  const { eastDeeperM, westRiseM, tiltM } = drivers;
  const share = eastDeeperM > 0 ? DEEPENING_SHARE : SHOALING_SHARE;
  const steady = steadyDepth(NORMAL_DEPTH_M[index], tiltM);
  return steady + eastDeeperM * share[index] - westRiseM * WEST_SHARE[index];
}

function sumOf(pulses: readonly PulseReading[], kind: PulseReading['kind'], lonE: number): number {
  return pulses.reduce(
    (sum, pulse) => (pulse.kind === kind ? sum + pulseShape(pulse, lonE) : sum),
    0,
  );
}

function writeLayer(target: OceanReading, drivers: Drivers): void {
  const { pulses, depthM, kelvinM, rossbyM, levelCm } = target;
  SAMPLE_LONS.forEach((lonE, index) => {
    const background = backgroundDepth(index, drivers);
    const kelvin = sumOf(pulses, 'kelvin', lonE);
    const rossby = sumOf(pulses, 'rossby', lonE);
    kelvinM[index] = kelvin;
    rossbyM[index] = rossby;
    depthM[index] = Math.max(background + kelvin + rossby, SHALLOWEST_M);
    levelCm[index] =
      (background - NORMAL_DEPTH_MEAN_M) * LEVEL_CM_PER_LAYER_METRE +
      (kelvin + rossby) * WAVE_LEVEL_CM_PER_METRE;
  });
}

function coastSeason(month: number): number {
  const { amplitudeC, warmestMonth, months } = COAST_SEASON;
  return amplitudeC * Math.cos((2 * Math.PI * (month - warmestMonth)) / months);
}

function normalSurface(index: number, month: number): number {
  const box = normalBoxAt(month) - NORMAL_BOX_MEAN_C;
  return (
    NORMAL_SURFACE_C[index] +
    box * BOX_SEASON_SHARE[index] +
    coastSeason(month) * COAST_SEASON_SHARE[index]
  );
}

function writeSurface(target: OceanReading, drivers: Drivers): void {
  const { month, anomalyC, coldPatchC } = drivers;
  const spread = anomalyC + coldPatchC * COLD_PATCH_BOX;
  const share = spread > 0 ? WARMING_SHARE : COOLING_SHARE;
  target.surfaceC.forEach((_, index) => {
    const change = spread * share[index] - coldPatchC * COLD_PATCH_SHARE[index];
    target.surfaceC[index] = Math.min(normalSurface(index, month) + change, WARMEST_C);
  });
}

function writeStorms({ storms }: OceanReading, { anomalyC }: Drivers): void {
  const shift = smoothstep(anomalyC, 0, STORMS.awayC);
  const cool = smoothstep(-anomalyC, 0, STORMS.coolC);
  storms.shift = shift;
  storms.lonE = lerp(lerp(STORMS.homeE, STORMS.laNinaE, cool), STORMS.awayE, shift);
  storms.halfWidthDeg = lerp(STORMS.homeHalfWidth, STORMS.awayHalfWidth, shift);
  storms.topKm = lerp(STORMS.usualTopKm, STORMS.strongTopKm, Math.max(shift, cool));
}

function writeWind(target: OceanReading, { tradeMs }: Drivers): void {
  const { storms, burst, windMs } = target;
  SAMPLE_LONS.forEach((lonE, index) => {
    const behind = (storms.lonE - lonE) / INFLOW.reachDeg;
    const inflow = INFLOW.peakMs * storms.shift * bump(clamp(behind * 2 - 1, -1, 1));
    windMs[index] = inflow - tradeMs * TRADE_SHARE[index] + burstWind(burst, lonE);
  });
}

function writeFish({ fish, depthM }: OceanReading, run: RunId, month: number): void {
  const layer = sampleAt(depthM, COAST_E);
  const gone = smoothstep(layer, FISH.leavesFromM, FISH.leavesToM);
  fish.amount = run === 'event' ? EVENT_RECORD.fish(month) : lerp(1, FISH.fewest, gone);
  fish.depthM = FISH.topM + layer * FISH.perLayerMetre;
  fish.south = gone;
}

function largestDeepening(depthM: Float32Array): number {
  return SAMPLE_LONS.reduce(
    (most, lonE, index) =>
      lonE < DEEPENING_FROM_E ? most : Math.max(most, depthM[index] - NORMAL_DEPTH_M[index]),
    0,
  );
}

function warmEdge(surfaceAt: (index: number) => number): number {
  const first = SAMPLE_LONS.findIndex((_, index) => surfaceAt(index) < WARM_POOL_C);
  if (first === -1) return EAST_EDGE_E;
  if (first === 0) return WEST_EDGE_E;
  const [warm, cool] = [surfaceAt(first - 1), surfaceAt(first)];
  return lerp(SAMPLE_LONS[first - 1], SAMPLE_LONS[first], (warm - WARM_POOL_C) / (warm - cool));
}

function monthlyEastDepth({ run, month, eastDepthM, kelvinM }: OceanReading): number {
  return eastDepthM - sampleAt(kelvinM, GAUGE_E) + wavesInMonthlyMean(run, month);
}

function writeSummary(target: OceanReading, drivers: Drivers): void {
  const { month, tradeMs } = drivers;
  const { depthM, levelCm, surfaceC, storms } = target;
  const last = SAMPLE_COUNT - 1;
  target.anomalyC = boxMean(surfaceC) - normalBoxAt(month);
  target.eastDepthM = sampleAt(depthM, GAUGE_E);
  target.eastMeanM = monthlyEastDepth(target);
  target.tiltM = depthM[0] - depthM[last];
  target.levelTiltCm = levelCm[0] - levelCm[last];
  target.deepeningM = largestDeepening(depthM);
  target.coastC = sampleAt(surfaceC, COAST_E);
  target.risingC = waterTemperature(RISING_FROM_M, sampleAt(depthM, COAST_E), target.coastC);
  target.warmEdgeShiftKm =
    (warmEdge((index) => surfaceC[index]) - warmEdge((index) => normalSurface(index, month))) *
    KM_PER_DEGREE;
  target.tradeMs = tradeMs;
  target.upwelling = clamp(tradeMs / NORMAL_TRADE_MS, RISE.least, RISE.most);
  target.coastRain = smoothstep(
    sampleAt(surfaceC, EAST_EDGE_E),
    COAST_RAIN_C.from,
    COAST_RAIN_C.to,
  );
  target.islandRain = 1 - ISLAND_RAIN_LOST * storms.shift;
}

export function createOcean(): OceanReading {
  const samples = () => new Float32Array(SAMPLE_COUNT);
  return {
    run: 'normal',
    month: 0,
    anomalyC: 0,
    eastDepthM: 0,
    eastMeanM: 0,
    tiltM: 0,
    levelTiltCm: 0,
    deepeningM: 0,
    coastC: 0,
    risingC: 0,
    warmEdgeShiftKm: 0,
    tradeMs: 0,
    upwelling: 0,
    coastRain: 0,
    islandRain: 0,
    burst: { lonE: 0, strength: 0 },
    storms: { lonE: 0, halfWidthDeg: 0, topKm: 0, shift: 0 },
    fish: { amount: 0, depthM: 0, south: 0 },
    pulses: createPulses(),
    depthM: samples(),
    kelvinM: samples(),
    rossbyM: samples(),
    levelCm: samples(),
    surfaceC: samples(),
    windMs: samples(),
    floatsE: new Float32Array(FLOAT_HOMES_E.length),
  };
}

export function readOcean(
  month: number,
  choices: OceanChoices,
  target: OceanReading = createOcean(),
): OceanReading {
  const run = runOf(choices);
  const drivers = driversOf(run, month, choices.wind);
  target.run = run;
  target.month = month;
  writePulses(target.pulses, run, month);
  writeBurst(target.burst, run, month);
  writeLayer(target, drivers);
  writeSurface(target, drivers);
  writeStorms(target, drivers);
  writeWind(target, drivers);
  writeFish(target, run, month);
  writeSummary(target, drivers);
  FLOAT_HOMES_E.forEach((homeE, index) => {
    target.floatsE[index] = floatLon(homeE, run, month);
  });
  return target;
}
