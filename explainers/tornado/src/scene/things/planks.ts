import {
  BoxGeometry,
  Color,
  Euler,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Quaternion,
} from 'three';
import type { Random } from '@core/random';
import type { Point } from '../../ids';

export const STUFFS = [
  'siding',
  'wood',
  'board',
  'shingle',
  'glass',
  'plaster',
  'wool',
  'concrete',
  'brick',
  'metal',
  'paint',
  'felt',
  'tile',
  'cloth',
] as const;

export type Stuff = (typeof STUFFS)[number];

export interface Plank {
  readonly stuff: Stuff;
  readonly tone: string;
  readonly piece: number;
  readonly at: Point;
  readonly size: Point;
  readonly tilt?: Point;
  readonly loose?: number;
  readonly inside?: boolean;
  readonly gable?: boolean;
}

export const LITTER = 2;

const SEATS = { place: 4, turn: 4, size: 4, seed: 4, tone: 4 } as const;

export function planksGeometry(
  planks: readonly Plank[],
  restOf: (piece: number) => Point,
  random: Random,
): InstancedBufferGeometry {
  const box = new BoxGeometry(1, 1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', box.getAttribute('position'));
  geometry.setAttribute('normal', box.getAttribute('normal'));
  geometry.setIndex(box.getIndex());
  const count = planks.length;
  const places = new Float32Array(count * SEATS.place);
  const turns = new Float32Array(count * SEATS.turn);
  const sizes = new Float32Array(count * SEATS.size);
  const seeds = new Float32Array(count * SEATS.seed);
  const tones = new Float32Array(count * SEATS.tone);
  const turn = new Quaternion();
  const angles = new Euler(0, 0, 0, 'YXZ');
  const color = new Color();
  planks.forEach(
    ({ stuff, tone, piece, at, size, tilt, loose = 1, inside = false, gable = false }, index) => {
      const rest = restOf(piece);
      const first = index * 4;
      places.set([at[0] - rest[0], at[1] - rest[1], at[2] - rest[2], piece], first);
      turn.setFromEuler(angles.set(...((tilt ?? [0, 0, 0]) as [number, number, number])));
      turns.set([turn.x, turn.y, turn.z, turn.w], first);
      sizes.set([...size, STUFFS.indexOf(stuff)], first);
      seeds.set([random(), random(), random(), loose], first);
      tones.set([...color.set(tone).toArray(), gable ? 2 : Number(inside)], first);
    },
  );
  const attach = (name: string, values: Float32Array) =>
    geometry.setAttribute(name, new InstancedBufferAttribute(values, 4));
  attach('aPlace', places);
  attach('aTurn', turns);
  attach('aSize', sizes);
  attach('aSeed', seeds);
  attach('aTone', tones);
  geometry.instanceCount = count;
  return geometry;
}
