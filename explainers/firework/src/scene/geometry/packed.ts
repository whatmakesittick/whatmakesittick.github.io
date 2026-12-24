import { Object3D, Vector3 } from 'three';
import type { Matrix4 } from 'three';
import { FULL_TURN, clamp, lerp, smoothstep } from '@core/math';
import { seededRandom } from '@core/random';
import type { PackingId, Star } from '../../ids';
import { FUSE_PATH, OUTER, SHEET, SHELL_INSIDE } from '../../model/geometry';
import { isFlat } from '../../model/packing';

export interface Grain {
  readonly matrix: Matrix4;
  readonly tone: number;
  readonly light: number;
}

export interface Ball {
  readonly centre: Vector3;
  readonly radius: number;
}

const SEED = 97;
const STEP = 3.85;
const LAYERS = 2;
const FIRST_DEPTH = 1.4;
const LAYER_DEPTH = 3.4;
const JITTER = 0.9;
const GRAIN = new Vector3(3.5, 2.1, 2);
const REACH = SHELL_INSIDE - 1.6;
const ROOM = { least: 0.7, full: 2.6 } as const;
const SMALLEST = 0.55;
const FUSE_CLEARANCE = 1.8;
const HIDDEN_DEPTH = OUTER.size * 0.9;
const BARED_DEPTH = 13;
const SHADOW = { edge: 1.35, dark: 0.34, depth: 0.5 } as const;

export function starsInCut(stars: readonly Star[]): readonly Star[] {
  return stars.filter(({ place, size }) => place[2] <= size / 2 && place[2] > -HIDDEN_DEPTH);
}

function roomAt(place: Vector3, stars: readonly Ball[], packing: PackingId): number {
  const { x, y, z } = place;
  const besideFuse = Math.abs(x) - FUSE_PATH.width / 2;
  const fuse = z > -FUSE_PATH.width ? Math.max(besideFuse, y - FUSE_PATH.top) : Infinity;
  const sheet = isFlat(packing) ? Math.hypot(x, y) - SHEET.radius : Infinity;
  return stars.reduce(
    (room, { centre, radius }) => {
      const covers = z > centre.z && centre.z > -BARED_DEPTH;
      const away = covers ? Math.hypot(x - centre.x, y - centre.y) : place.distanceTo(centre);
      return Math.min(room, away - radius);
    },
    Math.min(REACH - place.length(), fuse - FUSE_CLEARANCE, sheet),
  );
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
  const jitter = () => (random() - 0.5) * STEP * JITTER;
  const angle = () => random() * FULL_TURN;
  const grains: Grain[] = [];
  const grain = new Object3D();
  const { position: place } = grain;
  for (let layer = 0; layer < LAYERS; layer += 1) {
    for (let x = -REACH; x < REACH; x += STEP) {
      for (let y = -REACH; y < REACH; y += STEP) {
        const depth = FIRST_DEPTH + layer * LAYER_DEPTH + random() * 1.4;
        place.set(x + jitter(), y + jitter(), -depth);
        const room = roomAt(place, stars, packing);
        if (room < ROOM.least) continue;
        const size = lerp(SMALLEST, 1, clamp(room / ROOM.full, 0, 1)) * lerp(0.86, 1.18, random());
        grain.rotation.set(angle(), angle(), angle());
        grain.scale.copy(GRAIN).multiplyScalar(size);
        grain.updateMatrix();
        const lit = lerp(SHADOW.dark, 1, lightAt(place, stars, key));
        grains.push({
          matrix: grain.matrix.clone(),
          tone: random(),
          light: lit * lerp(1, SHADOW.depth, clamp(depth / (LAYERS * LAYER_DEPTH), 0, 1)),
        });
      }
    }
  }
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
