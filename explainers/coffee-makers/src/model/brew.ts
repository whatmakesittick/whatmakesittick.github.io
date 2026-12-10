import { clamp, lerp } from '@core/math';
import type {
  BrewReading,
  DripPose,
  EspressoPose,
  MachineId,
  MachinePoses,
  MokaPose,
} from '../ids';
import { rampShare, sampleCurve } from './curve';
import type { Curve, CurvePoint } from './curve';
import { CYCLE_UNITS } from './playback';
import {
  DRIP_FINAL_ML,
  DRIP_HELD_G,
  DRIP_RECIPE,
  ESPRESSO_RECIPE,
  MOKA_FINAL_ML,
  MOKA_RECIPE,
  WATER,
} from './recipes';
import {
  DRIP_BED_SOAKED_S,
  DRIP_EMPTY_S,
  DRIP_END_S,
  DRIP_FIRST_DROP_S,
  machineSeconds,
  phaseAt,
} from './timeMap';

interface MachineValues {
  pressureBar: number;
  waterTempC: number;
  coffeeMl: number;
}

export const MOKA_PRESSURE_BAR: Curve = [
  [0, 0],
  [160, 0.05],
  [200, 0.1],
  [225, 0.2],
  [250, 0.5],
  [275, 0.97],
  [295, 1.5],
  [310, 0.4],
  [320, 0],
];

export const MOKA_TANK_C: Curve = [
  [0, 20],
  [160, 68.7],
  [295, 117.2],
  [320, 117.2],
];

export const MOKA_FLOWED_G: Curve = [
  [0, 0],
  [140, 0],
  [160, 10],
  [200, 40],
  [250, 80],
  [295, 120],
  [320, 135],
];

export const DRIP_WATER_C: Curve = [
  [0, 20],
  [30, 80],
  [90, 93],
  [470, 93],
];

export const ESPRESSO_PRESSURE_BAR: Curve = [
  [0, 0],
  [2, 2],
  [3, 3.2],
  [7, 9],
  [30, 9],
  [31, 0],
  [34, 0],
];

export const ESPRESSO_CUP_ML: Curve = [
  [0, 0],
  [8, 0],
  [12, 4],
  [20, 17],
  [30, 35],
  [34, 36],
];

const MOKA_COLUMN_FLOW = { first: 0.6, full: 1, sputter: 0.5 } as const;
const MOKA_SPUTTER = { fullEndS: 315, last: 0.6 } as const;
const DRIP_SHOWER_FADE_S = 8;

export function waterTint(tempC: number): number {
  return clamp((tempC - WATER.roomC) / (WATER.hotC - WATER.roomC), 0, 1);
}

function mokaCoffeeMl(seconds: number): number {
  const flowed = sampleCurve(MOKA_FLOWED_G, seconds);
  if (seconds <= MOKA_RECIPE.regularEndS) return Math.max(0, flowed - MOKA_RECIPE.heldG);
  const share = rampShare(seconds, MOKA_RECIPE.regularEndS, MOKA_RECIPE.endS);
  return MOKA_RECIPE.regularFlowG - MOKA_RECIPE.heldG + MOKA_RECIPE.sputterAddedMl * share;
}

function dripPumpedShare(seconds: number): number {
  return rampShare(seconds, DRIP_RECIPE.warmUpS, DRIP_EMPTY_S);
}

function dripDrainShare(seconds: number): number {
  return rampShare(seconds, DRIP_EMPTY_S, DRIP_END_S);
}

function dripBasketPool(seconds: number): number {
  if (seconds < DRIP_EMPTY_S) return rampShare(seconds, DRIP_BED_SOAKED_S, DRIP_FIRST_DROP_S);
  return 1 - dripDrainShare(seconds);
}

function dripCoffeeMl(seconds: number): number {
  const pumped = DRIP_RECIPE.waterG * dripPumpedShare(seconds);
  const held = DRIP_HELD_G + DRIP_RECIPE.poolG;
  if (seconds < DRIP_EMPTY_S) return Math.max(0, pumped - held);
  return DRIP_RECIPE.waterG - held + DRIP_RECIPE.poolG * dripDrainShare(seconds);
}

function mokaValues(seconds: number): MachineValues {
  return {
    pressureBar: sampleCurve(MOKA_PRESSURE_BAR, seconds),
    waterTempC: sampleCurve(MOKA_TANK_C, seconds),
    coffeeMl: mokaCoffeeMl(seconds),
  };
}

function dripValues(seconds: number): MachineValues {
  return {
    pressureBar: DRIP_RECIPE.poolBar * dripBasketPool(seconds),
    waterTempC: sampleCurve(DRIP_WATER_C, seconds),
    coffeeMl: dripCoffeeMl(seconds),
  };
}

function espressoValues(seconds: number): MachineValues {
  return {
    pressureBar: sampleCurve(ESPRESSO_PRESSURE_BAR, seconds),
    waterTempC: ESPRESSO_RECIPE.brewC,
    coffeeMl: sampleCurve(ESPRESSO_CUP_ML, seconds),
  };
}

const MACHINE_VALUES: Readonly<Record<MachineId, (seconds: number) => MachineValues>> = {
  moka: mokaValues,
  drip: dripValues,
  espresso: espressoValues,
};

export function brewAt(machine: MachineId, units: number): BrewReading {
  const seconds = machineSeconds(machine, units);
  return { machine, phase: phaseAt(units), seconds, ...MACHINE_VALUES[machine](seconds) };
}

function mokaColumnFlow(seconds: number): number {
  if (seconds < MOKA_RECIPE.coffeeAtTopS) return 0;
  if (seconds > MOKA_RECIPE.regularEndS) return MOKA_COLUMN_FLOW.sputter;
  const share = rampShare(seconds, MOKA_RECIPE.coffeeAtTopS, MOKA_RECIPE.regularEndS);
  return lerp(MOKA_COLUMN_FLOW.first, MOKA_COLUMN_FLOW.full, share);
}

function mokaSputter(seconds: number): number {
  if (seconds < MOKA_RECIPE.regularEndS) return 0;
  return lerp(1, MOKA_SPUTTER.last, rampShare(seconds, MOKA_SPUTTER.fullEndS, MOKA_RECIPE.endS));
}

export function mokaPose(units: number): MokaPose {
  const seconds = machineSeconds('moka', units);
  const values = mokaValues(seconds);
  const flowed = sampleCurve(MOKA_FLOWED_G, seconds);
  return {
    boilerWater: (MOKA_RECIPE.waterG - flowed) / MOKA_RECIPE.waterG,
    waterTint: waterTint(values.waterTempC),
    pathFill: rampShare(seconds, MOKA_RECIPE.firstFlowS, MOKA_RECIPE.coffeeAtTopS),
    columnFlow: mokaColumnFlow(seconds),
    topCoffee: values.coffeeMl / MOKA_FINAL_ML,
    sputter: mokaSputter(seconds),
    pressureShare: clamp(values.pressureBar / MOKA_RECIPE.peakBar, 0, 1),
  };
}

function isDripPumping(seconds: number): boolean {
  return seconds >= DRIP_RECIPE.warmUpS && seconds < DRIP_EMPTY_S;
}

function dripShowerFlow(seconds: number): number {
  if (seconds < DRIP_RECIPE.warmUpS) return 0;
  return 1 - rampShare(seconds, DRIP_EMPTY_S, DRIP_EMPTY_S + DRIP_SHOWER_FADE_S);
}

function dripCarafeFlow(seconds: number): number {
  if (seconds < DRIP_FIRST_DROP_S) return 0;
  return 1 - dripDrainShare(seconds);
}

export function dripPose(units: number): DripPose {
  const seconds = machineSeconds('drip', units);
  const values = dripValues(seconds);
  return {
    reservoirWater: 1 - dripPumpedShare(seconds),
    waterTint: waterTint(values.waterTempC),
    heat: seconds < DRIP_EMPTY_S ? 1 : DRIP_RECIPE.keepWarmHeat,
    spurting: isDripPumping(seconds) ? 1 : 0,
    showerFlow: dripShowerFlow(seconds),
    bedWet: rampShare(seconds, DRIP_RECIPE.warmUpS, DRIP_BED_SOAKED_S),
    basketPool: dripBasketPool(seconds),
    carafeFlow: dripCarafeFlow(seconds),
    carafeCoffee: values.coffeeMl / DRIP_FINAL_ML,
  };
}

function espressoStream(seconds: number): number {
  if (seconds < ESPRESSO_RECIPE.firstDropS) return 0;
  if (seconds < ESPRESSO_RECIPE.pumpStopS) {
    return rampShare(seconds, ESPRESSO_RECIPE.firstDropS, ESPRESSO_RECIPE.fullStreamS);
  }
  const fade = rampShare(seconds, ESPRESSO_RECIPE.pumpStopS, ESPRESSO_RECIPE.endS);
  return ESPRESSO_RECIPE.dripStream * (1 - fade);
}

export function espressoPose(units: number): EspressoPose {
  const seconds = machineSeconds('espresso', units);
  const values = espressoValues(seconds);
  const pumping = seconds < ESPRESSO_RECIPE.pumpStopS;
  return {
    pumpOn: pumping,
    pressureShare: clamp(values.pressureBar / ESPRESSO_RECIPE.peakBar, 0, 1),
    bypass: pumping ? rampShare(seconds, ESPRESSO_RECIPE.bypassOpenS, ESPRESSO_RECIPE.peakS) : 0,
    groupOpen: pumping,
    venting: pumping
      ? 0
      : 1 - rampShare(seconds, ESPRESSO_RECIPE.pumpStopS, ESPRESSO_RECIPE.releaseEndS),
    puckWet: rampShare(seconds, ESPRESSO_RECIPE.wetStartS, ESPRESSO_RECIPE.peakS),
    streamFlow: espressoStream(seconds),
    cupCoffee: values.coffeeMl / ESPRESSO_RECIPE.yieldG,
    waterTint: waterTint(values.waterTempC),
  };
}

export function posesAt(units: number): MachinePoses {
  return { moka: mokaPose(units), drip: dripPose(units), espresso: espressoPose(units) };
}

export function pressureSamples(machine: MachineId, step: number): CurvePoint[] {
  const count = Math.floor(CYCLE_UNITS / step);
  return Array.from({ length: count + 1 }, (_, index) => {
    const units = index * step;
    return [units, brewAt(machine, units).pressureBar] as const;
  });
}
