import { smoothstep } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import type { BodyGeometry } from '../meshData';
import { MeshGraph } from './meshGraph';
import { WeightField } from './weightField';

const AXES = 3;
const REGION_CHANNELS = 2;
const FLIPPER_CHANNEL = 0;

const JAW_SEED_SHARES = [0.05, 0.11] as const;
const JAW_SEED_HALF_WIDTH_M = 0.08;
const JAW_SEED_BELOW_M = -0.4;
const HEAD_SEED_END_SHARE = 0.12;
const HEAD_SEED_ABOVE_M = -0.1;
const JAW_FULL_BEFORE_HINGE = 0.015;
const JAW_FREE_AFTER_HINGE = 0.035;
const HINGE_BAND_SHARE = 0.012;
const JAW_SEARCH_MARGIN_SHARE = 0.03;

const FLIPPER_ROOT_DEPTH_M = 0.15;
const FLIPPER_RAMP_M = 0.3;
const FLIPPER_SEARCH_REACH = 3;
const FIELD_MARGIN_M = 0.08;
const FLIPPER_SIDES = [1, -1] as const;

export interface JawMask {
  readonly weights: Float32Array;
  readonly field: WeightField;
  readonly hinge: readonly [x: number, y: number];
}

export interface FlipperMask {
  readonly sign: 1 | -1;
  readonly weights: Float32Array;
  readonly field: WeightField;
  readonly pivot: readonly [number, number, number];
  readonly axis: readonly [number, number, number];
}

export interface BodyMasks {
  readonly jaw: JawMask;
  readonly flippers: readonly FlipperMask[];
}

function shareOf(positions: Float32Array, v: number, lengthM: number): number {
  return (lengthM / 2 - positions[v * AXES]) / lengthM;
}

function verticesWhere(count: number, test: (v: number) => boolean): number[] {
  const out: number[] = [];
  for (let v = 0; v < count; v++) if (test(v)) out.push(v);
  return out;
}

function* jawMask(
  skin: BodyGeometry,
  graph: MeshGraph,
  lengthM: number,
  hingeShare: number,
): Steps<JawMask> {
  const p = skin.positions;
  const share = (v: number) => shareOf(p, v, lengthM);
  const jawSeeds = verticesWhere(
    skin.vertexCount,
    (v) =>
      share(v) > JAW_SEED_SHARES[0] &&
      share(v) < JAW_SEED_SHARES[1] &&
      Math.abs(p[v * AXES + 2]) < JAW_SEED_HALF_WIDTH_M &&
      p[v * AXES + 1] < JAW_SEED_BELOW_M,
  );
  const headSeeds = verticesWhere(
    skin.vertexCount,
    (v) => share(v) < HEAD_SEED_END_SHARE && p[v * AXES + 1] > HEAD_SEED_ABOVE_M,
  );
  const full = hingeShare - JAW_FULL_BEFORE_HINGE;
  const free = hingeShare + JAW_FREE_AFTER_HINGE;
  const inHead = (v: number) => share(v) < free + JAW_SEARCH_MARGIN_SHARE;
  const fromJaw = graph.distancesFrom(jawSeeds, inHead);
  yield;
  const fromHead = graph.distancesFrom(headSeeds, inHead);
  const weights = new Float32Array(skin.vertexCount);
  let hingeY = -Infinity;
  for (let v = 0; v < skin.vertexCount; v++) {
    if (fromJaw[v] >= fromHead[v]) continue;
    weights[v] = smoothstep(share(v), free, full);
    if (Math.abs(share(v) - hingeShare) < HINGE_BAND_SHARE)
      hingeY = Math.max(hingeY, p[v * AXES + 1]);
  }
  return {
    weights,
    field: new WeightField(p, weights, FIELD_MARGIN_M),
    hinge: [lengthM / 2 - hingeShare * lengthM, hingeY],
  };
}

function flipperMask(skin: BodyGeometry, graph: MeshGraph, sign: 1 | -1): FlipperMask {
  const p = skin.positions;
  const flagged = verticesWhere(
    skin.vertexCount,
    (v) => skin.regions[v * REGION_CHANNELS + FLIPPER_CHANNEL] > 0 && p[v * AXES + 2] * sign > 0,
  );
  const front = Math.max(...flagged.map((v) => p[v * AXES]));
  const root = centroid(
    p,
    flagged.filter((v) => p[v * AXES] > front - FLIPPER_ROOT_DEPTH_M),
  );
  const tip = flagged.reduce((best, v) =>
    distanceTo(p, v, root) > distanceTo(p, best, root) ? v : best,
  );
  const fromTip = graph.distancesFrom(
    [tip],
    undefined,
    distanceTo(p, tip, root) * FLIPPER_SEARCH_REACH,
  );
  const rootReach = fromTip[graph.nearestVertex(root[0], root[1], root[2])];
  const weights = new Float32Array(skin.vertexCount);
  for (let v = 0; v < skin.vertexCount; v++) {
    weights[v] = smoothstep(fromTip[v], rootReach, rootReach - FLIPPER_RAMP_M);
  }
  const reach = distanceTo(p, tip, root);
  const axis = [0, 1, 2].map((k) => (p[tip * AXES + k] - root[k]) / reach) as [
    number,
    number,
    number,
  ];
  return { sign, weights, field: new WeightField(p, weights, FIELD_MARGIN_M), pivot: root, axis };
}

function centroid(p: Float32Array, members: readonly number[]): [number, number, number] {
  const sum: [number, number, number] = [0, 0, 0];
  members.forEach((v) => {
    for (let k = 0; k < AXES; k++) sum[k] += p[v * AXES + k] / members.length;
  });
  return sum;
}

function distanceTo(p: Float32Array, v: number, point: readonly number[]): number {
  return Math.hypot(p[v * AXES] - point[0], p[v * AXES + 1] - point[1], p[v * AXES + 2] - point[2]);
}

export function* buildBodyMasks(
  skin: BodyGeometry,
  lengthM: number,
  hingeShare: number,
): Steps<BodyMasks> {
  const graph = new MeshGraph(skin.positions, skin.indices);
  yield;
  const jaw = yield* jawMask(skin, graph, lengthM, hingeShare);
  const flippers: FlipperMask[] = [];
  for (const sign of FLIPPER_SIDES) {
    yield;
    flippers.push(flipperMask(skin, graph, sign));
  }
  return { jaw, flippers };
}
