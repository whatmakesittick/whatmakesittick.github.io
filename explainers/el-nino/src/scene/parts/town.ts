import {
  BoxGeometry,
  BufferAttribute,
  Color,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
} from 'three';
import type { BufferGeometry, Mesh } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FULL_TURN, lerp } from '@core/math';
import { seededRandom } from '@core/random';
import type { Random } from '@core/random';
import { finishMesh } from '@core/scene/meshes';
import { FINISHES } from '../finishes';
import { TOWN } from '../geometry/town';
import type { PartContext } from './context';

const SEED = 1532;
const WALLS = ['#fff4e0', '#f6dcb4', '#ffffff', '#f3c98f', '#cfe3ea'] as const;
const ROOFS = ['#c8553a', '#b4452f', '#d66a43'] as const;
const LEAVES = ['#4f7f3c', '#3f6e34'] as const;
const TRUNK = '#6b4a30';
const HOUSES = { rings: [6, 10, 12], reach: [0.115, 0.215, 0.32] } as const;
const TREES = 16;
const SUNK = 0.03;

type Spot = readonly [x: number, z: number, turn: number];

function painted(geometry: BufferGeometry, color: string): BufferGeometry {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry;
  if (plain !== geometry) geometry.dispose();
  const { count } = plain.getAttribute('position');
  const colors = new Float32Array(count * 3);
  const tone = new Color(color);
  for (let index = 0; index < count; index += 1) tone.toArray(colors, index * 3);
  plain.setAttribute('color', new BufferAttribute(colors, 3));
  plain.deleteAttribute('uv');
  return plain;
}

function pick<Item>(items: readonly Item[], random: Random): Item {
  return items[Math.floor(random() * items.length)];
}

function placed(parts: readonly BufferGeometry[], [x, z, turn]: Spot): BufferGeometry[] {
  parts.forEach((part) => part.rotateY(turn).translate(x, 0, z));
  return [...parts];
}

function roofed(wide: number, deep: number, tall: number, color: string): BufferGeometry {
  return painted(
    new CylinderGeometry(0.0001, 0.7072, 1, 4)
      .rotateY(Math.PI / 4)
      .scale(wide * 1.14, tall, deep * 1.14),
    color,
  );
}

function house(spot: Spot, random: Random): BufferGeometry[] {
  const wide = lerp(0.062, 0.092, random());
  const deep = lerp(0.05, 0.07, random());
  const tall = lerp(0.045, 0.085, random());
  const roof = 0.032;
  const walls = painted(
    new BoxGeometry(wide, tall + SUNK, deep).translate(0, (tall - SUNK) / 2, 0),
    pick(WALLS, random),
  );
  const cover = roofed(wide, deep, roof, pick(ROOFS, random)).translate(0, tall + roof / 2, 0);
  return placed([walls, cover], spot);
}

function church(): BufferGeometry[] {
  const tower = (side: number) => [
    painted(new BoxGeometry(0.044, 0.2, 0.044).translate(side * 0.036, 0.09, 0.075), WALLS[2]),
    roofed(0.044, 0.044, 0.05, ROOFS[0]).translate(side * 0.036, 0.215, 0.075),
  ];
  const nave = painted(new BoxGeometry(0.105, 0.13, 0.16).translate(0, 0.05, 0), WALLS[2]);
  const cover = roofed(0.105, 0.16, 0.05, ROOFS[1]).translate(0, 0.14, 0);
  return placed([nave, cover, ...tower(-1), ...tower(1)], [0, 0, -0.5]);
}

function tree(spot: Spot, random: Random): BufferGeometry[] {
  const tall = lerp(0.05, 0.085, random());
  const trunk = painted(new ConeGeometry(0.008, tall + SUNK, 5).translate(0, tall / 2, 0), TRUNK);
  const crown = painted(
    new IcosahedronGeometry(lerp(0.026, 0.038, random()), 1).scale(1, 0.8, 1).translate(0, tall, 0),
    pick(LEAVES, random),
  );
  return placed([trunk, crown], spot);
}

function around(count: number, reach: number, random: Random): Spot[] {
  const first = random() * FULL_TURN;
  return Array.from({ length: count }, (_, index) => {
    const turn = first + ((index + (random() - 0.5) * 0.4) / count) * FULL_TURN;
    const away = reach * lerp(0.92, 1.1, random());
    return [Math.cos(turn) * away, Math.sin(turn) * away, -turn + Math.PI / 2];
  });
}

function townGeometry(): BufferGeometry {
  const random = seededRandom(SEED);
  const houses = HOUSES.rings.flatMap((count, ring) =>
    around(count, HOUSES.reach[ring], random).flatMap((spot) => house(spot, random)),
  );
  const trees = around(TREES, TOWN.flat + 0.05, random).flatMap((spot) => tree(spot, random));
  const parts = [...church(), ...houses, ...trees];
  const merged = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return merged;
}

export function buildTown(context: PartContext): Mesh {
  const mesh = finishMesh(context, townGeometry(), 'piura', FINISHES.town);
  mesh.position.set(TOWN.x, TOWN.y, TOWN.z);
  return mesh;
}
