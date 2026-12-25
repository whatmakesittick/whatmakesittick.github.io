import { clamp, easeInOutCubic, lerp, smoothstep } from '@core/math';
import type { OceanReading } from '../ids';
import { SAMPLE_COUNT, UNITS_PER_LAYER_METRE, levelToY, sampleAt } from '../model/scale';
import { FLOAT_HOMES_E } from '../model/waves';

const FIELDS = ['depthM', 'kelvinM', 'rossbyM', 'levelCm', 'surfaceC', 'windMs'] as const;
const LENGTHS = {
  ...(Object.fromEntries(FIELDS.map((id) => [id, SAMPLE_COUNT])) as Record<FieldId, number>),
  floatsE: FLOAT_HOMES_E.length,
};

type FieldId = (typeof FIELDS)[number];
type ArrayId = keyof typeof LENGTHS;

const ARRAY_IDS: readonly ArrayId[] = [...FIELDS, 'floatsE'];

interface Scalars {
  stormsE: number;
  stormsHalfWidth: number;
  stormsTopKm: number;
  stormsShift: number;
  coastRain: number;
  islandRain: number;
  fishAmount: number;
  fishDepthM: number;
  fishSouth: number;
  upwelling: number;
  risingC: number;
  burstE: number;
  burstStrength: number;
}

type ScalarId = keyof Scalars;

export type DrawnOcean = Readonly<Record<ArrayId, Float32Array>> & Readonly<Scalars>;

const READERS: Readonly<Record<ScalarId, (ocean: OceanReading) => number>> = {
  stormsE: ({ storms }) => storms.lonE,
  stormsHalfWidth: ({ storms }) => storms.halfWidthDeg,
  stormsTopKm: ({ storms }) => storms.topKm,
  stormsShift: ({ storms }) => storms.shift,
  coastRain: ({ coastRain }) => coastRain,
  islandRain: ({ islandRain }) => islandRain,
  fishAmount: ({ fish }) => fish.amount,
  fishDepthM: ({ fish }) => fish.depthM,
  fishSouth: ({ fish }) => fish.south,
  upwelling: ({ upwelling }) => upwelling,
  risingC: ({ risingC }) => risingC,
  burstE: ({ burst }) => burst.lonE,
  burstStrength: ({ burst }) => burst.strength,
};

const SCALAR_IDS = Object.keys(READERS) as ScalarId[];
const SCALARS_FROM = ARRAY_IDS.reduce((sum, id) => sum + LENGTHS[id], 0);
const SIZE = SCALARS_FROM + SCALAR_IDS.length;

export const SETTLE_SECONDS = 0.9;
const LONGEST_STEP_MONTHS = 1;
const FOLLOWS_SURFACE_M = { from: 40, to: 130 } as const;

export const BORDER_RULE = FOLLOWS_SURFACE_M;

function viewsOf(values: Float32Array): DrawnOcean {
  const arrays: Partial<Record<ArrayId, Float32Array>> = {};
  let from = 0;
  ARRAY_IDS.forEach((id) => {
    arrays[id] = values.subarray(from, from + LENGTHS[id]);
    from += LENGTHS[id];
  });
  const drawn = arrays as Record<ArrayId, Float32Array>;
  SCALAR_IDS.forEach((id, index) =>
    Object.defineProperty(drawn, id, {
      enumerable: true,
      get: () => values[SCALARS_FROM + index],
    }),
  );
  return drawn as DrawnOcean;
}

function write(target: Float32Array, ocean: OceanReading): void {
  let from = 0;
  ARRAY_IDS.forEach((id) => {
    target.set(ocean[id], from);
    from += LENGTHS[id];
  });
  SCALAR_IDS.forEach((id, index) => {
    target[SCALARS_FROM + index] = READERS[id](ocean);
  });
}

type Followed = Pick<OceanReading, 'run' | 'month' | 'tradeMs'>;

function isJump(from: Followed, to: Followed): boolean {
  if (from.run !== to.run) return true;
  if (to.run === 'wind' && from.tradeMs !== to.tradeMs) return true;
  return Math.abs(to.month - from.month) > LONGEST_STEP_MONTHS;
}

export class SettlingOcean {
  readonly drawn: DrawnOcean;
  private readonly values = new Float32Array(SIZE);
  private readonly from = new Float32Array(SIZE);
  private readonly goal = new Float32Array(SIZE);
  private readonly stillness: boolean;
  private last: Followed;
  private share = 1;

  constructor(ocean: OceanReading, stillness: boolean) {
    this.stillness = stillness;
    this.drawn = viewsOf(this.values);
    this.last = { run: ocean.run, month: ocean.month, tradeMs: ocean.tradeMs };
    write(this.goal, ocean);
    this.values.set(this.goal);
  }

  get isSettled(): boolean {
    return this.share === 1;
  }

  take(ocean: OceanReading): void {
    const { run, month, tradeMs } = ocean;
    write(this.goal, ocean);
    if (this.isSettled && !this.stillness && isJump(this.last, ocean)) {
      this.from.set(this.values);
      this.share = 0;
    }
    this.last = { run, month, tradeMs };
    this.mix();
  }

  advance(deltaSeconds: number): boolean {
    if (this.isSettled) return false;
    this.share = Math.min(this.share + deltaSeconds / SETTLE_SECONDS, 1);
    this.mix();
    return true;
  }

  private mix(): void {
    if (this.isSettled) {
      this.values.set(this.goal);
      return;
    }
    const eased = easeInOutCubic(this.share);
    this.goal.forEach((goal, index) => {
      this.values[index] = lerp(this.from[index], goal, eased);
    });
  }
}

export function surfaceYAt({ levelCm }: DrawnOcean, lonE: number): number {
  return levelToY(sampleAt(levelCm, lonE));
}

export function layerY(depthM: number, surfaceY: number): number {
  const follows = 1 - smoothstep(depthM, FOLLOWS_SURFACE_M.from, FOLLOWS_SURFACE_M.to);
  return surfaceY * follows - depthM * UNITS_PER_LAYER_METRE;
}

export function borderYAt(ocean: DrawnOcean, lonE: number): number {
  return layerY(Math.max(sampleAt(ocean.depthM, lonE), 0), surfaceYAt(ocean, lonE));
}

export function largestOf(values: ArrayLike<number>): number {
  return Array.from(values).reduce((most, value) => Math.max(most, Math.abs(value)), 0);
}

export function heldLon(lonE: number, from: number, to: number): number {
  return clamp(lonE, from, to);
}
