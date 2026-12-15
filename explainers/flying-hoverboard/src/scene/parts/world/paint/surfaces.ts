import { hash2, tileNoise } from '../noise';
import { APRON } from '../site';
import { band, grey, pixelHash, ramp } from './texel';
import type { Rgba } from './texel';

type Rgb = readonly [number, number, number];

export const STONE_TILE_M = 2;
export const TREAD_TILE_M = 0.5;
export const ROAD_TILE = { across: 6, along: 24 } as const;

const CONCRETE = {
  size: 512,
  base: [0.6, 0.59, 0.56] as Rgb,
  paint: [0.88, 0.88, 0.84] as Rgb,
  joints: { x: [-2.5, 2.5], z: [-2, 2], width: 0.012, depth: 0.55, lip: 0.035, lipLight: 0.08 },
  border: { inset: 0.45, width: 0.07 },
  ring: { radius: 2.9, width: 0.06 },
  wear: { from: 0.45, to: 0.65 },
  stain: { from: 0.62, to: 0.78, depth: 0.22 },
  swept: { radius: 3.6, light: 0.06 },
  edge: { reach: 0.3, depth: 0.12 },
  puddles: { cells: [5, 4], from: 0.5, to: 0.62, darken: 0.3 },
  mottle: 0.18,
  grain: 0.08,
  seed: 61,
} as const;

const TREAD = {
  cells: 4,
  length: 0.4,
  width: 0.085,
  soft: 0.35,
  base: 0.42,
  lift: 0.3,
  grain: 0.06,
} as const;
const STONE = {
  courses: 5,
  blocks: 2,
  joint: 0.018,
  chamfer: 0.05,
  tone: 0.24,
  base: 0.74,
  mortar: 0.6,
  seed: 67,
} as const;
const ROAD = {
  base: 0.24,
  cloud: 0.1,
  grain: 0.07,
  edge: { at: 0.035, width: 0.011 },
  centre: { width: 0.009, dashes: 3, share: 0.45 },
  line: 0.78,
  wearFrom: 0.55,
  seed: 71,
} as const;
const DIAGONAL = Math.SQRT1_2;

function mixRgb(from: Rgb, to: Rgb, share: number): Rgb {
  const mix = (index: number) => from[index] + (to[index] - from[index]) * share;
  return [mix(0), mix(1), mix(2)];
}

function nearest(value: number, lines: readonly number[]): number {
  return Math.min(...lines.map((line) => Math.abs(value - line)));
}

function jointShade(x: number, z: number): number {
  const { joints } = CONCRETE;
  const distance = Math.min(nearest(x, joints.x), nearest(z, joints.z));
  return (
    1 -
    joints.depth * band(distance, 0, joints.width) +
    joints.lipLight * band(distance, joints.lip, joints.width)
  );
}

function paintShare(x: number, z: number, wear: number): number {
  const { border, ring } = CONCRETE;
  const halfX = (APRON.x[1] - APRON.x[0]) / 2;
  const halfZ = (APRON.z[1] - APRON.z[0]) / 2;
  const toEdge = Math.min(halfX - Math.abs(x), halfZ - Math.abs(z));
  const line = Math.max(
    1 - ramp(Math.abs(toEdge - border.inset), border.width * 0.8, border.width),
    1 - ramp(Math.abs(Math.hypot(x, z) - ring.radius), ring.width * 0.8, ring.width),
  );
  return line * (1 - ramp(wear, CONCRETE.wear.from, CONCRETE.wear.to));
}

export function concreteTexel(u: number, v: number): Rgba {
  const x = APRON.x[0] + u * (APRON.x[1] - APRON.x[0]);
  const z = APRON.z[0] + v * (APRON.z[1] - APRON.z[0]);
  const { seed, stain, swept, edge, mottle, grain } = CONCRETE;
  const cloud = tileNoise(u, v, 10, 8, 4, seed);
  const blot = tileNoise(u, v, 4, 3, 3, seed + 1);
  const wear = tileNoise(u, v, 30, 24, 3, seed + 2);
  const toEdge = Math.min(
    (APRON.x[1] - APRON.x[0]) / 2 - Math.abs(x),
    (APRON.z[1] - APRON.z[0]) / 2 - Math.abs(z),
  );
  const level =
    (1 + mottle * (cloud - 0.5)) *
    (1 + grain * (pixelHash(u, v, CONCRETE.size, seed) - 0.5)) *
    jointShade(x, z) *
    (1 - stain.depth * ramp(blot, stain.from, stain.to)) *
    (1 + swept.light * (1 - ramp(Math.hypot(x, z), 0, swept.radius))) *
    (1 - edge.depth * (1 - ramp(toEdge, 0, edge.reach)) * wear);
  const { puddles } = CONCRETE;
  const puddle = ramp(tileNoise(u, v, ...puddles.cells, 3, seed + 3), puddles.from, puddles.to);
  const colour = mixRgb(CONCRETE.base, CONCRETE.paint, paintShare(x, z, wear));
  const wet = level * (1 - puddles.darken * puddle);
  return [colour[0] * wet, colour[1] * wet, colour[2] * wet, puddle];
}

export function treadTexel(u: number, v: number): Rgba {
  const { cells, length, width, soft, base, lift, grain } = TREAD;
  const column = Math.floor(u * cells);
  const row = Math.floor(v * cells);
  const x = u * cells - column - 0.5;
  const y = v * cells - row - 0.5;
  const turn = (column + row) % 2 === 0 ? 1 : -1;
  const along = (x + turn * y) * DIAGONAL;
  const across = (turn * x - y) * DIAGONAL;
  const lens = ramp(1 - (along / length) ** 2 - (across / width) ** 2, 0, soft);
  return grey(base + lift * lens + grain * (pixelHash(u, v, 128, 3) - 0.5));
}

export function stoneTexel(u: number, v: number): Rgba {
  const { courses, blocks, joint, chamfer, tone, base, seed } = STONE;
  const course = Math.floor(v * courses);
  const inCourse = v * courses - course;
  const shifted = u * blocks + hash2(course, 0, seed);
  const block = Math.floor(shifted);
  const inBlock = shifted - block;
  const edgeV = Math.min(inCourse, 1 - inCourse) / courses;
  const edgeU = Math.min(inBlock, 1 - inBlock) / blocks;
  const toJoint = Math.min(edgeU, edgeV) * STONE_TILE_M;
  const blockTone =
    base + tone * (hash2(course, ((block % blocks) + blocks) % blocks, seed + 1) - 0.5);
  const weather = tileNoise(u, v, 8, 8, 4, seed + 2);
  const level =
    blockTone * (0.75 + 0.5 * weather) * (0.8 + 0.2 * ramp(toJoint, joint, joint + chamfer));
  return grey(toJoint < joint ? base * STONE.mortar : level);
}

export function roadTexel(u: number, v: number): Rgba {
  const { edge, centre, line, seed } = ROAD;
  const cloud = tileNoise(u, v, 4, 16, 3, seed) - 0.5;
  const asphalt = ROAD.base + ROAD.cloud * cloud + ROAD.grain * (pixelHash(u, v, 256, seed) - 0.5);
  const edgeLine = Math.max(band(u, edge.at, edge.width), band(u, 1 - edge.at, edge.width));
  const dash = (v * centre.dashes) % 1 < centre.share ? band(u, 0.5, centre.width) : 0;
  const worn = 1 - ramp(tileNoise(u, v, 8, 32, 3, seed + 1), ROAD.wearFrom, 1);
  return grey(asphalt + (line - asphalt) * Math.max(edgeLine, dash) * worn);
}
