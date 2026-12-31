import { BufferAttribute, BufferGeometry } from 'three';
import { FULL_TURN, smoothstep, toRadians } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { LAKE } from '../constants';
import type { Spot } from '../constants';
import type { Noise } from './noise';

export type Flat = readonly [x: number, z: number];

export function flatAt({ azimuthDeg, metres }: Spot): Flat {
  const turn = toRadians(azimuthDeg);
  return [Math.sin(turn) * metres, -Math.cos(turn) * metres];
}

interface Island extends Spot {
  readonly wide: number;
  readonly deep: number;
  readonly turn: number;
}

function insideOf(island: Island): (x: number, z: number) => number {
  const [middleX, middleZ] = flatAt(island);
  const turn = toRadians(island.azimuthDeg) + island.turn;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return (x, z) => {
    const [dx, dz] = [x - middleX, z - middleZ];
    const across = (dx * cos + dz * sin) / island.wide;
    const along = (dx * sin - dz * cos) / island.deep;
    return (1 - Math.hypot(across, along)) * Math.min(island.wide, island.deep);
  };
}

const BANK = { wide: 5, high: 0.9 } as const;
const FAR_BANK = { wide: 45, high: 2.6 } as const;
const ROUGH = { shore: 3.4, land: 0.55, drift: 0.05 } as const;

export interface Relief {
  shoreAt(turn: number): number;
  inland(x: number, z: number): number;
  height(x: number, z: number): number;
}

export function reliefOf({ at }: Noise): Relief {
  const islands = [LAKE.cabin, LAKE.point, LAKE.behind].map(insideOf);
  const { nearest, swing } = LAKE.shore;
  const near = (x: number, z: number) =>
    Math.max(...islands.map((inside) => inside(x, z))) + ROUGH.shore * at(x * 1.7 + 31, z * 1.7);
  const shoreAt = (turn: number) =>
    nearest + swing * (1 + 0.6 * Math.sin(turn * 2 + 0.4) + 0.4 * Math.sin(turn * 7 + 2));
  const far = (x: number, z: number) => Math.hypot(x, z) - shoreAt(Math.atan2(x, -z));
  return {
    shoreAt,
    inland: (x, z) => Math.max(near(x, z), far(x, z)),
    height(x, z) {
      const [here, there] = [near(x, z), far(x, z)];
      const bank = BANK.high * smoothstep(here, 0, BANK.wide);
      const rise = FAR_BANK.high * smoothstep(there, 0, FAR_BANK.wide);
      const land = Math.max(bank, rise);
      const rough = land * ROUGH.land * at(x * 0.9, z * 0.9 + 17);
      return land + rough + ROUGH.drift * at(x * 2.3 + z * 1.1, z * 2.6 - x * 1.1);
    },
  };
}

const FIRST_M = 0.15;
const LAST_M = 620;
const ROUND = { full: 220, plain: 150 } as const;
const OUT = { full: 74, plain: 52 } as const;
const SLOPE_M = 0.35;

export function* landGeometry({ inland, height }: Relief, plain: boolean): Steps<BufferGeometry> {
  const [round, out] = plain ? [ROUND.plain, OUT.plain] : [ROUND.full, OUT.full];
  const count = (round + 1) * out;
  const places = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const lands = new Float32Array(count);
  const faces: number[] = [];
  const stretch = Math.log(LAST_M / FIRST_M);
  for (let row = 0; row < out; row += 1) {
    const metres = FIRST_M * Math.exp((stretch * row) / (out - 1));
    const reach = SLOPE_M * Math.max(1, metres / 40);
    for (let side = 0; side <= round; side += 1) {
      const turn = (FULL_TURN * side) / round;
      const [x, z] = [Math.sin(turn) * metres, -Math.cos(turn) * metres];
      const index = row * (round + 1) + side;
      const east = height(x + reach, z) - height(x - reach, z);
      const south = height(x, z + reach) - height(x, z - reach);
      const size = Math.hypot(east, 2 * reach, south);
      places.set([x, height(x, z), z], index * 3);
      normals.set([-east / size, (2 * reach) / size, -south / size], index * 3);
      lands[index] = inland(x, z);
      if (row > 0 && side > 0) {
        const before = index - round - 1;
        faces.push(before - 1, before, index - 1, index - 1, before, index);
      }
    }
    if (row % 6 === 0) yield;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(places, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setAttribute('aInland', new BufferAttribute(lands, 1));
  geometry.setIndex(faces);
  return geometry;
}
