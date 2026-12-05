import { Matrix3, Vector3 } from 'three';

const AXES = 3;
const REGION_CHANNELS = 2;
const ALONG_ONE = 255;
const HEAD_ALONG = 0.08;
const STERNAL_PAIR = 1;

export const LUNG_FLOOR = 0.2;
export const RIB_IN_ANGLE = 0.4;
export const RIB_BACK_ANGLE = 0.32;
const RIGID_SHARE = 0.65;
const FLEX_START = 0.3;
const FIRST_FREE_FOLD = 0.85;
const STERNAL_BACK_FOLD = 0.35;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function lungScale(lungShare: number): number {
  return Math.max(LUNG_FLOOR, Math.cbrt(clamp01(lungShare)));
}

export interface LungPivots {
  readonly left: readonly number[];
  readonly right: readonly number[];
}

export function lungShift(
  rest: Float32Array,
  pivots: LungPivots,
  scale: number,
  out: Float32Array,
): void {
  const pull = 1 - scale;
  for (let i = 0; i < rest.length; i += AXES) {
    const pivot = rest[i + 2] < 0 ? pivots.left : pivots.right;
    for (let axis = 0; axis < AXES; axis++) out[i + axis] = (pivot[axis] - rest[i + axis]) * pull;
  }
}

export interface RibRig {
  readonly rest: Float32Array;
  readonly normals: Float32Array;
  readonly pair: Uint8Array;
  readonly along: Float32Array;
  readonly side: Int8Array;
  readonly heads: Float32Array;
  readonly pairCount: number;
}

function headSlot(pair: number, side: number): number {
  return (pair * 2 + (side < 0 ? 0 : 1)) * AXES;
}

export function createRibRig(
  positions: Float32Array,
  normals: Float32Array,
  regions: Uint8Array,
): RibRig {
  const count = positions.length / AXES;
  const pair = new Uint8Array(count);
  const along = new Float32Array(count);
  const side = new Int8Array(count);
  let pairCount = 0;
  for (let v = 0; v < count; v++) {
    pair[v] = regions[v * REGION_CHANNELS];
    along[v] = regions[v * REGION_CHANNELS + 1] / ALONG_ONE;
    side[v] = positions[v * AXES + 2] < 0 ? -1 : 1;
    pairCount = Math.max(pairCount, pair[v]);
  }
  const heads = new Float32Array((pairCount + 1) * 2 * AXES);
  const counts = new Float32Array((pairCount + 1) * 2);
  for (let v = 0; v < count; v++) {
    if (!pair[v] || along[v] > HEAD_ALONG) continue;
    const slot = headSlot(pair[v], side[v]);
    for (let axis = 0; axis < AXES; axis++) heads[slot + axis] += positions[v * AXES + axis];
    counts[slot / AXES]++;
  }
  for (let slot = 0; slot < counts.length; slot++) {
    for (let axis = 0; axis < AXES; axis++) heads[slot * AXES + axis] /= counts[slot] || 1;
  }
  return { rest: positions, normals, pair, along, side, heads, pairCount };
}

export function pairFold(pair: number, pairCount: number): { inward: number; back: number } {
  if (pair === STERNAL_PAIR) return { inward: FIRST_FREE_FOLD, back: STERNAL_BACK_FOLD };
  const free = Math.max(1, pairCount - STERNAL_PAIR - 1);
  const ramp = FIRST_FREE_FOLD + ((1 - FIRST_FREE_FOLD) * (pair - STERNAL_PAIR - 1)) / free;
  return { inward: ramp, back: ramp };
}

export function alongProfile(along: number): number {
  return RIGID_SHARE + (1 - RIGID_SHARE) * smoothstep(FLEX_START, 1, along);
}

export function sternalProfile(along: number): number {
  return Math.sin(Math.PI * clamp01(along));
}

const turn = new Matrix3();
const aboutX = new Matrix3();
const aboutZ = new Matrix3();
const local = new Vector3();
const moved = new Vector3();
const normal = new Vector3();

function setTurn(inward: number, back: number): Matrix3 {
  const ci = Math.cos(inward);
  const si = Math.sin(inward);
  const cb = Math.cos(back);
  const sb = Math.sin(back);
  aboutX.set(1, 0, 0, 0, ci, -si, 0, si, ci);
  aboutZ.set(cb, -sb, 0, sb, cb, 0, 0, 0, 1);
  return turn.multiplyMatrices(aboutZ, aboutX);
}

export function foldRibs(rig: RibRig, fold: number, shift: Float32Array, bend: Float32Array): void {
  const amount = clamp01(fold);
  const { rest, normals, heads } = rig;
  for (let v = 0; v < rig.pair.length; v++) {
    const at = v * AXES;
    const pair = rig.pair[v];
    if (!pair || amount === 0) {
      shift.fill(0, at, at + AXES);
      bend.fill(0, at, at + AXES);
      continue;
    }
    const weights = pairFold(pair, rig.pairCount);
    const profile = alongProfile(rig.along[v]) * amount;
    const bow = pair === STERNAL_PAIR ? sternalProfile(rig.along[v]) * amount : profile;
    const inward = rig.side[v] * RIB_IN_ANGLE * weights.inward * bow;
    const back = -RIB_BACK_ANGLE * weights.back * profile;
    setTurn(inward, back);
    const slot = headSlot(pair, rig.side[v]);
    local.set(
      rest[at] - heads[slot],
      rest[at + 1] - heads[slot + 1],
      rest[at + 2] - heads[slot + 2],
    );
    moved.copy(local).applyMatrix3(turn);
    shift[at] = moved.x - local.x;
    shift[at + 1] = moved.y - local.y;
    shift[at + 2] = moved.z - local.z;
    normal.fromArray(normals, at);
    moved.copy(normal).applyMatrix3(turn);
    bend[at] = moved.x - normal.x;
    bend[at + 1] = moved.y - normal.y;
    bend[at + 2] = moved.z - normal.z;
  }
}

export function ribWidth(rest: Float32Array, shift?: Float32Array): number {
  let widest = 0;
  for (let i = 0; i < rest.length; i += AXES) {
    widest = Math.max(widest, Math.abs(rest[i + 2] + (shift ? shift[i + 2] : 0)));
  }
  return widest * 2;
}
