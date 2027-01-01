import { clamp, lerp, smoothstep } from '@core/math';
import { BufferAttribute, BufferGeometry } from 'three';
import { HOUSE_AT } from '../../model';
import { ROAD, ROAD_GLSL, besideRoad, roadSlope, roadX } from './road';
import { YARD_GLSL } from './yard';

const { abs, hypot, max } = Math;

export const PATCH_IDS = ['near', 'around', 'outside'] as const;
export type PatchId = (typeof PATCH_IDS)[number];

interface PatchBox {
  readonly east: number;
  readonly south: number;
  readonly half: number;
}

export const PATCHES: Readonly<Record<PatchId, PatchBox>> = {
  near: { east: 0, south: 0, half: 4000 },
  around: { east: 4000, south: 4000, half: 32_000 },
  outside: { east: 0, south: 0, half: 100_000 },
};

export interface HeightGrid {
  readonly side: number;
  readonly heights: Float32Array;
}

export type HeightGrids = Readonly<Record<PatchId, HeightGrid>>;
export type LandAt = (x: number, z: number) => number;

const SEAM = 0.84;
const BED = { from: ROAD.bedM, to: 30 } as const;
const DITCH = { at: 11.5, wide: 3.2, deep: 0.7 } as const;
const BANK = { from: 13, to: 24, high: 1.9, back: 70 } as const;

const YARD = { level: 14, until: 40 } as const;

function insideShare({ east, south, half }: PatchBox, x: number, z: number): number {
  const out = max(abs(x - east), abs(z - south)) / half;
  return 1 - smoothstep(out, SEAM, 1);
}

function sampled({ side, heights }: HeightGrid, box: PatchBox, x: number, z: number): number {
  const across = clamp(((x - box.east) / (2 * box.half) + 0.5) * side - 0.5, 0, side - 1);
  const down = clamp(((z - box.south) / (2 * box.half) + 0.5) * side - 0.5, 0, side - 1);
  const [west, north] = [Math.floor(across), Math.floor(down)];
  const [east, south] = [Math.min(west + 1, side - 1), Math.min(north + 1, side - 1)];
  const row = (at: number) =>
    lerp(heights[at * side + west], heights[at * side + east], across - west);
  return lerp(row(north), row(south), down - north);
}

function besideBed(offM: number): number {
  const away = abs(offM);
  const ditch = -DITCH.deep * Math.exp(-(((away - DITCH.at) / DITCH.wide) ** 2));
  const bank =
    offM > 0
      ? BANK.high *
        smoothstep(away, BANK.from, BANK.to) *
        (1 - smoothstep(away, BANK.to, BANK.back))
      : 0;
  return ditch + bank;
}

export function landOf(grids: HeightGrids): LandAt {
  const wild: LandAt = (x, z) => {
    const outside = sampled(grids.outside, PATCHES.outside, x, z);
    const around = sampled(grids.around, PATCHES.around, x, z);
    const near = sampled(grids.near, PATCHES.near, x, z);
    const far = lerp(outside, around, insideShare(PATCHES.around, x, z));
    return lerp(far, near, insideShare(PATCHES.near, x, z));
  };
  const graded: LandAt = (x, z) => {
    const share = insideShare(PATCHES.near, x, z);
    const slope = roadSlope(z);
    const long = hypot(1, slope);
    const off = (x - roadX(z)) / long;
    if (abs(off) > BANK.back || share <= 0) return wild(x, z);
    const [roadEast, roadSouth] = besideRoad(z + (off * slope) / long, 0);
    const bed = (1 - smoothstep(abs(off), BED.from, BED.to)) * share;
    return lerp(wild(x, z), wild(roadEast, roadSouth), bed) + besideBed(off) * share;
  };
  return (x, z) => {
    const [houseX, houseZ] = HOUSE_AT;
    const yard = 1 - smoothstep(hypot(x - houseX, z - houseZ), YARD.level, YARD.until);
    return yard > 0 ? lerp(graded(x, z), wild(houseX, houseZ), yard) : graded(x, z);
  };
}

export const FLAT: HeightGrids = {
  near: { side: 1, heights: new Float32Array(1) },
  around: { side: 1, heights: new Float32Array(1) },
  outside: { side: 1, heights: new Float32Array(1) },
};

const RINGS_M = { from: 0.8, to: 170_000 } as const;

export type GridSize = readonly [rings: number, sectors: number];

export function landGeometry([rings, sectors]: GridSize): BufferGeometry {
  const places = new Float32Array((rings * sectors + 1) * 3);
  for (let ring = 0; ring < rings; ring += 1) {
    const out = RINGS_M.from * (RINGS_M.to / RINGS_M.from) ** (ring / (rings - 1));
    for (let sector = 0; sector < sectors; sector += 1) {
      const turn = (sector / sectors) * 2 * Math.PI;
      const place = [Math.cos(turn) * out, 0, Math.sin(turn) * out];
      places.set(place, (ring * sectors + sector + 1) * 3);
    }
  }
  const at = (ring: number, sector: number) => ring * sectors + (sector % sectors) + 1;
  const faces: number[] = [];
  for (let sector = 0; sector < sectors; sector += 1) {
    faces.push(0, at(0, sector + 1), at(0, sector));
    for (let ring = 1; ring < rings; ring += 1) {
      const [low, next] = [at(ring - 1, sector), at(ring - 1, sector + 1)];
      const [high, last] = [at(ring, sector), at(ring, sector + 1)];
      faces.push(low, next, high, high, next, last);
    }
  }
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(places, 3))
    .setIndex(new BufferAttribute(Uint32Array.from(faces), 1));
}

const box = ({ east, south, half }: PatchBox) =>
  `vec3(${[east, south, half].map((value) => value.toFixed(1)).join(', ')})`;

export const LAND_GLSL = /* glsl */ `
uniform highp sampler2D uLandNear;
uniform highp sampler2D uLandAround;
uniform highp sampler2D uLandOutside;
const vec3 NEAR_BOX = ${box(PATCHES.near)};
const vec3 AROUND_BOX = ${box(PATCHES.around)};
const vec3 OUTSIDE_BOX = ${box(PATCHES.outside)};
const vec2 HOUSE = vec2(${HOUSE_AT.map((place) => place.toFixed(1)).join(', ')});
${ROAD_GLSL}
${YARD_GLSL}
vec2 inPatch(vec3 box, vec2 p) { return (p - box.xy) / (2. * box.z) + .5; }
float patchShare(vec3 box, vec2 p) {
  vec2 off = abs(p - box.xy) / box.z;
  return 1. - smoothstep(${SEAM.toFixed(2)}, 1., max(off.x, off.y));
}
float landNear(vec2 p) { return textureLod(uLandNear, inPatch(NEAR_BOX, p), 0.).r; }
float landAt(vec2 p) {
  float near = patchShare(NEAR_BOX, p);
  if (near >= 1.) return landNear(p);
  float far = mix(textureLod(uLandOutside, inPatch(OUTSIDE_BOX, p), 0.).r, textureLod(uLandAround, inPatch(AROUND_BOX, p), 0.).r, patchShare(AROUND_BOX, p));
  return mix(far, landNear(p), near);
}
float gradedLandAt(vec2 p, vec2 road) {
  float yard = smoothstep(${YARD.until.toFixed(1)}, ${YARD.level.toFixed(1)}, length(p - HOUSE));
  if (yard > 0.) return mix(landAt(p), landAt(HOUSE), yard);
  float away = abs(road.x);
  float share = patchShare(NEAR_BOX, p);
  if (away > ${BANK.back.toFixed(1)} || share <= 0.) return landAt(p);
  float bed = (1. - smoothstep(${BED.from.toFixed(1)}, ${BED.to.toFixed(1)}, away)) * share;
  float ditch = -${DITCH.deep.toFixed(2)} * exp(-pow((away - ${DITCH.at.toFixed(1)}) / ${DITCH.wide.toFixed(1)}, 2.));
  float bank = road.x > 0. ? ${BANK.high.toFixed(2)} * smoothstep(${BANK.from.toFixed(1)}, ${BANK.to.toFixed(1)}, away) * (1. - smoothstep(${BANK.to.toFixed(1)}, ${BANK.back.toFixed(1)}, away)) : 0.;
  return mix(landAt(p), landAt(vec2(roadX(road.y), road.y)), bed) + (ditch + bank) * share;
}
`;
