import { seededRandom } from '@core/random';
import { hash2, tileNoise } from '../noise';
import { LAYOUTS } from './layouts';
import { band, crowns, pixelHash, ramp } from './texel';
import type { Rgba } from './texel';

const SEEDS = {
  warp: 3,
  bed: 5,
  streak: 9,
  joint: 13,
  mottle: 17,
  leaf: 21,
  ground: 29,
  crown: 31,
  break: 37,
  pit: 41,
};
const BEDS = { count: 14, thinnest: 0.25, spread: 2.6 } as const;
const WARP = { cellsU: 3, cellsV: 2, reach: 0.04 } as const;
const BEDDING = {
  crack: 0.05,
  ledge: 0.1,
  ledgeWidth: 0.05,
  recessShare: 0.7,
  breakCells: 9,
} as const;
const STREAK = { cellsU: 12, cellsV: 2, from: 0.55, to: 0.8, depth: 0.2 } as const;
const JOINT = { cells: 4, jitter: 0.6, width: 0.003, sway: 0.02, depth: 0.45, show: 0.56 } as const;
const MOTTLE = { cells: 10, octaves: 4, base: 0.62, gain: 0.76 } as const;
const PITS = { cells: 34, from: 0.62, depth: 0.45 } as const;
const ROCK = { base: 0.52, crack: 0.55, ledge: 0.3, toneFrom: 0.72, toneSpan: 0.5 } as const;
const HEIGHT = {
  base: 0.5,
  bulge: 0.3,
  crack: 0.35,
  joint: 0.3,
  recess: 0.18,
  mottle: 0.3,
  pit: 0.3,
} as const;
const CANOPY = { big: 5, small: 9, smallShare: 0.85, gap: 0.14, lit: 0.62, leaf: 0.16 } as const;
const GROUND = { base: 0.42, pebbles: 46, pebble: 0.26, grain: 0.22, cloud: 0.3 } as const;

const BED_TOPS: readonly number[] = (() => {
  const random = seededRandom(SEEDS.bed);
  const thickness = Array.from(
    { length: BEDS.count },
    () => BEDS.thinnest + BEDS.spread * random() ** 2,
  );
  const total = thickness.reduce((sum, value) => sum + value, 0);
  let top = 0;
  return thickness.map((value) => (top += value / total));
})();

function bedAt(v: number): readonly [index: number, share: number] {
  const wrapped = v - Math.floor(v);
  const index = BED_TOPS.findIndex((top) => wrapped < top);
  const bottom = index > 0 ? BED_TOPS[index - 1] : 0;
  return [index, (wrapped - bottom) / (BED_TOPS[index] - bottom)];
}

function joint(u: number, v: number): number {
  const column = Math.floor(u * JOINT.cells);
  const centre =
    (column + 0.5 + JOINT.jitter * (hash2(column, 0, SEEDS.joint) - 0.5)) / JOINT.cells;
  const sway = (tileNoise(0.5, v, 1, 6, 2, SEEDS.joint + column) - 0.5) * JOINT.sway;
  const shown = ramp(tileNoise(centre, v, 1, 4, 2, SEEDS.joint), JOINT.show, JOINT.show + 0.08);
  return band(u - centre - sway, 0, JOINT.width) * shown;
}

function rock(u: number, v: number): readonly [albedo: number, height: number] {
  const warp = (tileNoise(u, v, WARP.cellsU, WARP.cellsV, 2, SEEDS.warp) - 0.5) * WARP.reach;
  const [index, share] = bedAt(v + warp);
  const tone = ROCK.toneFrom + ROCK.toneSpan * hash2(index, 0, SEEDS.bed);
  const recess = hash2(index, 1, SEEDS.bed) > BEDDING.recessShare ? 1 : 0;
  const broken = tileNoise(u, v, BEDDING.breakCells, 1, 2, SEEDS.break);
  const crack = (1 - ramp(share, 0, BEDDING.crack)) * ramp(broken, 0.3, 0.6);
  const ledge = band(share, BEDDING.ledge, BEDDING.ledgeWidth) * broken;
  const streak = ramp(
    tileNoise(u, v, STREAK.cellsU, STREAK.cellsV, 3, SEEDS.streak),
    STREAK.from,
    STREAK.to,
  );
  const seam = joint(u, v);
  const mottle = tileNoise(u, v, MOTTLE.cells, MOTTLE.cells, MOTTLE.octaves, SEEDS.mottle);
  const pit = ramp(tileNoise(u, v, PITS.cells, PITS.cells, 2, SEEDS.pit), PITS.from, 1);
  const albedo =
    ROCK.base *
    tone *
    (1 - ROCK.crack * crack) *
    (1 + ROCK.ledge * ledge) *
    (1 - STREAK.depth * streak) *
    (1 - JOINT.depth * seam) *
    (1 - PITS.depth * pit) *
    (MOTTLE.base + MOTTLE.gain * mottle);
  const height =
    HEIGHT.base +
    HEIGHT.bulge * Math.sqrt(Math.sin(Math.PI * share)) -
    HEIGHT.crack * crack -
    HEIGHT.joint * seam -
    HEIGHT.recess * recess -
    HEIGHT.pit * pit +
    HEIGHT.mottle * (mottle - 0.5);
  return [albedo, height];
}

function canopy(u: number, v: number): number {
  const top = Math.max(
    crowns(u, v, CANOPY.big, SEEDS.crown),
    CANOPY.smallShare * crowns(u, v, CANOPY.small, SEEDS.crown + 7),
  );
  const leaf = tileNoise(u, v, 40, 40, 2, SEEDS.leaf) - 0.5;
  return CANOPY.gap + CANOPY.lit * top + CANOPY.leaf * leaf;
}

function ground(u: number, v: number): number {
  const pebble = crowns(u, v, GROUND.pebbles, SEEDS.ground);
  const grain = pixelHash(u, v, LAYOUTS.terrain.width, SEEDS.ground) - 0.5;
  const cloud = tileNoise(u, v, 12, 12, 3, SEEDS.ground + 3) - 0.5;
  return GROUND.base + GROUND.pebble * pebble + GROUND.grain * grain + GROUND.cloud * cloud;
}

export function terrainTexel(u: number, v: number): Rgba {
  const [albedo, height] = rock(u, v);
  return [albedo, canopy(u, v), ground(u, v), height];
}
