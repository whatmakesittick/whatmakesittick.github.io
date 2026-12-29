import { clamp, smoothstep } from '@core/math';
import { MASS_PART_IDS } from '../ids';
import type { MassPartId, MassReading, Run } from '../ids';
import { line } from './curve';
import type { Node } from './curve';
import { boosterLeft, coreBurnt } from './engines';
import { MOMENTS } from './moments';

export const FULL_MASS: Readonly<Record<MassPartId, number>> = {
  boosterShells: 190,
  boosterFuel: 1253.7,
  core: 103.9,
  hydrogen: 143.8,
  oxygen: 843.7,
  tower: 8.2,
  upper: 5.8,
  upperFuel: 29,
  module: 6.9,
  moduleFuel: 8.6,
  cabin: 10.4,
};

const MIX = 6.03;
const RAISE = { seconds: 30, tonnes: 0.7 } as const;
const SWING_T = 23.6;
const PUSH_T = 3;
const SMALL_BURNS_T = 0.4;
const SHIELD = { seconds: 300, tonnes: 0.8 } as const;
const COVER_T = 0.3;

const HYDROGEN_FILL: readonly Node[] = [
  [MOMENTS.filling, 0],
  [-34_260, 0.02],
  [-29_460, 0.98],
  [-28_800, 1],
];
const OXYGEN_FILL: readonly Node[] = [
  [MOMENTS.filling, 0],
  [-35_400, 0.01],
  [-23_520, 1],
];
const UPPER_FILL: readonly Node[] = [
  [-28_800, 0],
  [MOMENTS.full, 1],
];

const hydrogenFill = line(HYDROGEN_FILL);
const oxygenFill = line(OXYGEN_FILL);
const upperFill = line(UPPER_FILL);

type Parts = Readonly<Record<MassPartId, number>>;

function shareOf(seconds: number, from: number, to: number): number {
  return clamp((seconds - from) / (to - from), 0, 1);
}

function upperBurnt(seconds: number): number {
  const { raise, swing, swingEnd } = MOMENTS;
  const raised = RAISE.tonnes * shareOf(seconds, raise, raise + RAISE.seconds);
  return raised + SWING_T * shareOf(seconds, swing, swingEnd);
}

function moduleBurnt(seconds: number): number {
  const { push, pushEnd, module } = MOMENTS;
  const pushed = PUSH_T * shareOf(seconds, push, pushEnd);
  return pushed + SMALL_BURNS_T * shareOf(seconds, pushEnd, module);
}

function cabinLost(seconds: number): number {
  const { air, cover, mains } = MOMENTS;
  const charred = SHIELD.tonnes * smoothstep(seconds, air, air + SHIELD.seconds);
  return charred + COVER_T * smoothstep(seconds, cover, mains);
}

function partsAt(seconds: number, { kind }: Run): Parts {
  const kept = kind === 'kept';
  const on = (leaves: number) => (kept || seconds < leaves ? 1 : 0);
  const [core, upper] = [on(MOMENTS.core), on(MOMENTS.upper)];
  const module = kind === 'aimed' ? 1 : on(MOMENTS.module);
  const burnt = coreBurnt(seconds) / (1 + MIX);
  const full = FULL_MASS;
  return {
    boosterShells: full.boosterShells * on(MOMENTS.boosters),
    boosterFuel: full.boosterFuel * boosterLeft(seconds),
    core: full.core * core,
    hydrogen: core * (full.hydrogen * hydrogenFill(seconds) - burnt),
    oxygen: core * (full.oxygen * oxygenFill(seconds) - burnt * MIX),
    tower: full.tower * on(MOMENTS.tower),
    upper: full.upper * upper,
    upperFuel: upper * (full.upperFuel * upperFill(seconds) - (kept ? 0 : upperBurnt(seconds))),
    module: full.module * module,
    moduleFuel: module * (full.moduleFuel - (kept ? 0 : moduleBurnt(seconds))),
    cabin: full.cabin - (kind === 'flight' ? cabinLost(seconds) : 0),
  };
}

export function massAt(seconds: number, run: Run): MassReading {
  const parts = partsAt(seconds, run);
  return { parts, total: MASS_PART_IDS.reduce((total, id) => total + parts[id], 0) };
}
