import { at } from './centerline.ts';
import type { Point2 } from './centerline.ts';

const AXES = 3;
const HEAD_BONE = 0;
const PRIOR_STRENGTH = 0.05;
const TINY = 1e-9;

export interface Chain {
  readonly shares: readonly number[];
  readonly joints: readonly Point2[];
}

export interface BonePose {
  readonly origin: Point2;
  readonly angles: readonly number[];
}

export interface Influence {
  readonly boneA: Uint8Array;
  readonly boneB: Uint8Array;
  readonly weightA: Float32Array;
}

export function createChain(trunkShares: readonly number[], neutral: readonly Point2[]): Chain {
  const shares = [trunkShares[0], ...trunkShares];
  return { shares, joints: shares.map((share) => at(neutral, share)) };
}

function boneEnd(chain: Chain, bone: number): number {
  return bone + 1 < chain.shares.length ? chain.shares[bone + 1] : 1;
}

export function chordAngle(line: readonly Point2[], from: number, to: number): number {
  const a = at(line, from);
  const b = at(line, to);
  return Math.atan2(a.y - b.y, a.x - b.x);
}

interface Pair {
  readonly from: Point2;
  readonly to: Point2;
}

function centroid(points: Float32Array, members: readonly number[]): Point2 {
  let x = 0;
  let y = 0;
  for (const v of members) {
    x += points[v * AXES];
    y += points[v * AXES + 1];
  }
  return { x: x / members.length, y: y / members.length };
}

function rotationAbout(
  neutral: Float32Array,
  frame: Float32Array,
  members: readonly number[],
  pivots: Pair,
): number {
  let dot = 0;
  let cross = 0;
  for (const v of members) {
    const ax = neutral[v * AXES] - pivots.from.x;
    const ay = neutral[v * AXES + 1] - pivots.from.y;
    const bx = frame[v * AXES] - pivots.to.x;
    const by = frame[v * AXES + 1] - pivots.to.y;
    dot += ax * bx + ay * by;
    cross += ax * by - ay * bx;
  }
  return Math.atan2(cross, dot);
}

export function segmentMembers(chain: Chain, shares: Float32Array, fitted: Uint8Array): number[][] {
  const members: number[][] = chain.shares.map(() => []);
  shares.forEach((share, v) => {
    if (fitted[v]) members[boneOf(chain, share)].push(v);
  });
  return members;
}

export function fitPose(
  chain: Chain,
  neutral: Float32Array,
  frame: Float32Array,
  members: readonly (readonly number[])[],
): BonePose {
  const head = members[HEAD_BONE];
  const neutralCentre = centroid(neutral, head);
  const frameCentre = centroid(frame, head);
  const headTurn = rotationAbout(neutral, frame, head, { from: neutralCentre, to: frameCentre });
  const neck = chain.joints[1];
  const cos = Math.cos(headTurn);
  const sin = Math.sin(headTurn);
  const origin = {
    x: frameCentre.x + (neck.x - neutralCentre.x) * cos - (neck.y - neutralCentre.y) * sin,
    y: frameCentre.y + (neck.x - neutralCentre.x) * sin + (neck.y - neutralCentre.y) * cos,
  };
  const angles = chain.shares.map(() => 0);
  angles[HEAD_BONE] = headTurn;
  let pivot = origin;
  for (let bone = 1; bone < chain.joints.length; bone++) {
    angles[bone] = rotationAbout(neutral, frame, members[bone], {
      from: chain.joints[bone],
      to: pivot,
    });
    if (bone + 1 < chain.joints.length) {
      const dx = chain.joints[bone + 1].x - chain.joints[bone].x;
      const dy = chain.joints[bone + 1].y - chain.joints[bone].y;
      const c = Math.cos(angles[bone]);
      const s = Math.sin(angles[bone]);
      pivot = { x: pivot.x + dx * c - dy * s, y: pivot.y + dx * s + dy * c };
    }
  }
  return { origin, angles };
}

export function trunkAngles(chain: Chain, line: readonly Point2[]): number[] {
  return chain.shares.map((share, bone) =>
    bone === HEAD_BONE ? 0 : chordAngle(line, share, boneEnd(chain, bone)),
  );
}

export function posedJoints(chain: Chain, pose: BonePose): Point2[] {
  const posed: Point2[] = chain.joints.map(() => ({ ...pose.origin }));
  for (let bone = 1; bone + 1 < chain.joints.length; bone++) {
    const dx = chain.joints[bone + 1].x - chain.joints[bone].x;
    const dy = chain.joints[bone + 1].y - chain.joints[bone].y;
    const cos = Math.cos(pose.angles[bone]);
    const sin = Math.sin(pose.angles[bone]);
    posed[bone + 1] = {
      x: posed[bone].x + dx * cos - dy * sin,
      y: posed[bone].y + dx * sin + dy * cos,
    };
  }
  return posed;
}

export function boneTransform(
  chain: Chain,
  pose: BonePose,
  posed: readonly Point2[],
  bone: number,
  point: Point2,
): Point2 {
  const pivot = chain.joints[bone === HEAD_BONE ? 1 : bone];
  const target = posed[bone === HEAD_BONE ? 1 : bone];
  const cos = Math.cos(pose.angles[bone]);
  const sin = Math.sin(pose.angles[bone]);
  const dx = point.x - pivot.x;
  const dy = point.y - pivot.y;
  return { x: target.x + dx * cos - dy * sin, y: target.y + dx * sin + dy * cos };
}

function boneOf(chain: Chain, share: number): number {
  if (share < chain.shares[1]) return HEAD_BONE;
  let bone = 1;
  while (bone + 1 < chain.shares.length && share >= chain.shares[bone + 1]) bone++;
  return bone;
}

export function candidatePair(chain: Chain, share: number): [number, number, number] {
  const bone = boneOf(chain, share);
  const last = chain.shares.length - 1;
  if (bone === HEAD_BONE) {
    const start = chain.shares[1] - (chain.shares[2] - chain.shares[1]);
    const t = (share - start) / (chain.shares[1] - start);
    return [HEAD_BONE, 1, 1 - Math.min(1, Math.max(0, t)) * 0.5];
  }
  const start = chain.shares[bone];
  const end = boneEnd(chain, bone);
  const t = (share - start) / (end - start);
  if (t < 0.5) {
    const previous = bone === 1 ? HEAD_BONE : bone - 1;
    return [bone, previous, 0.5 + t];
  }
  if (bone === last) return [bone, bone, 1];
  return [bone, bone + 1, 1.5 - t];
}

export function defaultInfluence(chain: Chain, shares: Float32Array): Influence {
  const influence = {
    boneA: new Uint8Array(shares.length),
    boneB: new Uint8Array(shares.length),
    weightA: new Float32Array(shares.length),
  };
  shares.forEach((share, v) => {
    const [a, b, w] = candidatePair(chain, share);
    influence.boneA[v] = a;
    influence.boneB[v] = b;
    influence.weightA[v] = w;
  });
  return influence;
}

export interface FrameFit {
  readonly frame: Float32Array;
  readonly pose: BonePose;
  readonly posed: readonly Point2[];
}

export function fitInfluence(
  chain: Chain,
  neutral: Float32Array,
  shares: Float32Array,
  fits: readonly FrameFit[],
): Influence {
  const influence = defaultInfluence(chain, shares);
  for (let v = 0; v < shares.length; v++) {
    const a = influence.boneA[v];
    const b = influence.boneB[v];
    if (a === b) continue;
    const point = { x: neutral[v * AXES], y: neutral[v * AXES + 1] };
    let numerator = 0;
    let denominator = 0;
    for (const fit of fits) {
      const pa = boneTransform(chain, fit.pose, fit.posed, a, point);
      const pb = boneTransform(chain, fit.pose, fit.posed, b, point);
      const tx = fit.frame[v * AXES] - pb.x;
      const ty = fit.frame[v * AXES + 1] - pb.y;
      const dx = pa.x - pb.x;
      const dy = pa.y - pb.y;
      numerator += dx * tx + dy * ty;
      denominator += dx * dx + dy * dy;
    }
    const prior = PRIOR_STRENGTH * (denominator / fits.length + TINY);
    const weight = (numerator + prior * influence.weightA[v]) / (denominator + prior);
    influence.weightA[v] = Math.min(1, Math.max(0, weight));
  }
  return influence;
}

export function reconstructionError(
  chain: Chain,
  neutral: Float32Array,
  influence: Influence,
  fits: readonly FrameFit[],
): number {
  let sum = 0;
  let count = 0;
  for (const fit of fits) {
    for (let v = 0; v < influence.weightA.length; v++) {
      const point = { x: neutral[v * AXES], y: neutral[v * AXES + 1] };
      const pa = boneTransform(chain, fit.pose, fit.posed, influence.boneA[v], point);
      const pb = boneTransform(chain, fit.pose, fit.posed, influence.boneB[v], point);
      const w = influence.weightA[v];
      const dx = pa.x * w + pb.x * (1 - w) - fit.frame[v * AXES];
      const dy = pa.y * w + pb.y * (1 - w) - fit.frame[v * AXES + 1];
      const dz = neutral[v * AXES + 2] - fit.frame[v * AXES + 2];
      sum += dx * dx + dy * dy + dz * dz;
      count++;
    }
  }
  return Math.sqrt(sum / count);
}

export function errorByShare(
  chain: Chain,
  neutral: Float32Array,
  shares: Float32Array,
  influence: Influence,
  fits: readonly FrameFit[],
  bins: number,
): number[] {
  const sums = new Array<number>(bins + 1).fill(0);
  const counts = new Array<number>(bins + 1).fill(0);
  for (const fit of fits) {
    for (let v = 0; v < shares.length; v++) {
      const point = { x: neutral[v * AXES], y: neutral[v * AXES + 1] };
      const pa = boneTransform(chain, fit.pose, fit.posed, influence.boneA[v], point);
      const pb = boneTransform(chain, fit.pose, fit.posed, influence.boneB[v], point);
      const w = influence.weightA[v];
      const dx = pa.x * w + pb.x * (1 - w) - fit.frame[v * AXES];
      const dy = pa.y * w + pb.y * (1 - w) - fit.frame[v * AXES + 1];
      const dz = neutral[v * AXES + 2] - fit.frame[v * AXES + 2];
      const bin = Math.round(Math.min(1, Math.max(0, shares[v])) * bins);
      sums[bin] += dx * dx + dy * dy + dz * dz;
      counts[bin]++;
    }
  }
  return sums.map((sum, k) => Math.sqrt(sum / Math.max(1, counts[k])));
}
