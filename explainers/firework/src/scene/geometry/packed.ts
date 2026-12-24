import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { FULL_TURN, clamp, lerp, smoothstep } from '@core/math';
import { seededRandom } from '@core/random';
import type { PackingId, Star } from '../../ids';
import { FUSE_PATH, OUTER, RING, SHEET, SHELL_INSIDE } from '../../model/geometry';

export interface Grain {
  readonly matrix: Matrix4;
  readonly tone: number;
  readonly light: number;
}

export interface Ball {
  readonly centre: Vector3;
  readonly radius: number;
}

interface Face {
  readonly across: Vector3;
  readonly along: Vector3;
  readonly out: Vector3;
  readonly from: number;
  readonly to: number;
}

const SEED = 97;
const STEP = 4.3;
const HEART_STEP = 3.1;
const LAYERS = 3;
const FIRST_DEPTH = 1.4;
const LAYER_DEPTH = 3;
const JITTER = 0.9;
const GRAIN = new Vector3(3.5, 2.1, 2);
const SIZES = { least: 0.82, most: 1.16 } as const;
const REACH = SHELL_INSIDE - 2.2;
const CLEARANCE = { star: 1.2, fuse: 2.6, under: 3 } as const;
const HIDDEN_DEPTH = OUTER.size * 1.35;
const SHADOW = { edge: 1.35, dark: 0.34, depth: 0.55 } as const;

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
export const SHELF_OUT = new Vector3(0, Math.cos(RING.tilt), Math.sin(RING.tilt));
const SHELF_ALONG = new Vector3(0, -Math.sin(RING.tilt), Math.cos(RING.tilt));

const WHOLE_CUT: readonly Face[] = [{ across: X, along: Y, out: Z, from: -REACH, to: REACH }];
const STEPPED_CUT: readonly Face[] = [
  { across: X, along: Y, out: Z, from: -REACH, to: -1 },
  { across: X, along: SHELF_ALONG, out: SHELF_OUT, from: -REACH, to: -1 },
];

function facesOf(packing: PackingId): readonly Face[] {
  return packing === 'ring' ? STEPPED_CUT : WHOLE_CUT;
}

export function starsInCut(stars: readonly Star[], packing: PackingId): readonly Star[] {
  return stars.filter(({ place, size }) => {
    if (place[2] > size / 2) return false;
    if (packing !== 'ring') return place[2] > -HIDDEN_DEPTH;
    return place[2] > -size || SHELF_OUT.dot(new Vector3(...place)) > -size / 2;
  });
}

function inTheWay(place: Vector3, stars: readonly Ball[], packing: PackingId): boolean {
  const { x, y, z } = place;
  if (place.length() > REACH) return true;
  const besideFuse = Math.abs(x) < FUSE_PATH.width / 2 + CLEARANCE.fuse;
  if (besideFuse && y < FUSE_PATH.top + CLEARANCE.fuse && z > -FUSE_PATH.width) return true;
  if (packing === 'heart' && Math.hypot(x, y) < SHEET.radius - (z < -CLEARANCE.under ? 1 : -2)) {
    return true;
  }
  return stars.some(({ centre, radius }) => {
    const reach = radius + CLEARANCE.star + (z > centre.z - 1 ? 1.2 : 0);
    return centre.distanceToSquared(place) < reach * reach;
  });
}

function lightAt(place: Vector3, stars: readonly Ball[], key: Vector3): number {
  const toward = new Vector3();
  return stars.reduce((light, { centre, radius }) => {
    toward.copy(centre).sub(place);
    const along = toward.dot(key);
    if (along < 0) return light;
    const miss = Math.sqrt(Math.max(toward.lengthSq() - along * along, 0));
    return Math.min(light, smoothstep(miss, radius * 0.6, radius * SHADOW.edge));
  }, 1);
}

export function packGrains(
  packing: PackingId,
  stars: readonly Ball[],
  key: Vector3,
): readonly Grain[] {
  const random = seededRandom(SEED);
  const step = packing === 'heart' ? HEART_STEP : STEP;
  const jitter = () => (random() - 0.5) * step * JITTER;
  const grains: Grain[] = [];
  const turn = new Quaternion();
  const size = new Vector3();
  facesOf(packing).forEach(({ across, along, out, from, to }) => {
    for (let layer = 0; layer < LAYERS; layer += 1) {
      for (let x = -REACH; x < REACH; x += step) {
        for (let y = from; y < to; y += step) {
          const depth = FIRST_DEPTH + layer * LAYER_DEPTH + random() * 1.4;
          const place = new Vector3()
            .addScaledVector(across, x + jitter())
            .addScaledVector(along, Math.min(y + jitter(), to))
            .addScaledVector(out, -depth);
          if (inTheWay(place, stars, packing)) continue;
          turn.setFromEuler(
            new Euler(random() * FULL_TURN, random() * FULL_TURN, random() * FULL_TURN),
          );
          size.copy(GRAIN).multiplyScalar(lerp(SIZES.least, SIZES.most, random()));
          const deep = clamp(depth / (LAYERS * LAYER_DEPTH), 0, 1);
          const shaded = lerp(SHADOW.dark, 1, lightAt(place, stars, key));
          grains.push({
            matrix: new Matrix4().compose(place, turn, size),
            tone: random(),
            light: shaded * lerp(1, SHADOW.depth, deep),
          });
        }
      }
    }
  });
  return grains;
}

export function shadowNeighbour(ball: Ball, balls: readonly Ball[], key: Vector3): Ball | null {
  const toward = new Vector3();
  let best: Ball | null = null;
  let least = Infinity;
  balls.forEach((other) => {
    if (other === ball) return;
    toward.copy(other.centre).sub(ball.centre);
    const along = toward.dot(key);
    if (along <= 0 || toward.length() > (ball.radius + other.radius) * 1.6) return;
    const miss = toward.addScaledVector(key, -along).length();
    if (miss >= least) return;
    least = miss;
    best = other;
  });
  return best;
}
