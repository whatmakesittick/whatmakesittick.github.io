import {
  DynamicDrawUsage,
  Euler,
  Group,
  IcosahedronGeometry,
  Matrix4,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from 'three';
import type { BufferGeometry, Material } from 'three';
import type { AssemblyState, Lump } from '../../../ids';
import { HEAP_CLEAR_S, LUMP_SEEDS } from '../../../model/breakthrough';
import { GRAVITY } from '../../../model/constants';
import { PORTAL } from '../../../model/layout';
import { instancedOf, meshOf } from '../context';
import type { PartContext } from '../context';
import { hash, metreUv, shade, smooth, tint } from './geometry';
import { FLOOR, WHITE } from './pieces';
import type { Cell } from './plug';

const HEAP = { halfWidth: 4, out: 5, height: 2.5, back: -0.9 } as const;
const DEBRIS_PER_CELL = 5;
const HEAP_ROCKS = 70;
const ROLL_S = 0.9;
const DRIFT_M_PER_S = 0.8;

export function heapShape(x: number, z: number): number {
  const across = Math.max(0, 1 - (x / HEAP.halfWidth) ** 2) ** 0.8;
  const out = z < 0 ? 1 : Math.max(0, 1 - z / HEAP.out) ** 1.3;
  const lumps = 0.12 * Math.sin(x * 2.1 + z * 1.3) * Math.sin(z * 2.7 - x * 0.9);
  return Math.max(0, HEAP.height * across * out * (1 + lumps));
}

export interface HeapState {
  width: number;
  height: number;
}

export function heapScale(fraction: number): HeapState {
  return { width: fraction ** 0.3, height: fraction ** 0.55 };
}

export function heapTop(heap: HeapState, x: number, z: number): number {
  if (heap.width <= 0) return FLOOR;
  return FLOOR + heap.height * heapShape(x / heap.width, z / heap.width);
}

function rockGeometry(): BufferGeometry {
  const geometry = new IcosahedronGeometry(0.5, 1);
  const position = geometry.attributes.position;
  const point = new Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    const key =
      Math.round(point.x * 97) * 1.3 +
      Math.round(point.y * 89) * 2.9 +
      Math.round(point.z * 83) * 4.7;
    point.multiplyScalar(0.78 + 0.34 * hash(key));
    position.setXYZ(i, point.x, point.y * 0.8, point.z);
  }
  geometry.computeVertexNormals();
  return tint(geometry, (p) => shade(WHITE, 0.72 + 0.3 * hash(p.x * 13 + p.y * 7)));
}

function heapGeometry(): BufferGeometry {
  const width = HEAP.halfWidth * 2 + 1;
  const depth = HEAP.out - HEAP.back + 0.6;
  const geometry = new PlaneGeometry(width, depth, 36, 24).rotateX(-Math.PI / 2);
  geometry.translate(0, 0, HEAP.back + depth / 2);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const [x, z] = [position.getX(i), position.getZ(i)];
    position.setY(i, heapShape(x, z) - 0.06 + 0.05 * hash(x * 3.1 + z * 7.7));
  }
  geometry.computeVertexNormals();
  const tinted = tint(geometry, (p) =>
    shade(WHITE, 0.62 + 0.18 * smooth(0, 1.2, p.y) + 0.14 * hash(p.x * 5 + p.z * 11)),
  );
  return metreUv(tinted, 3);
}

interface Rock {
  x: number;
  y: number;
  z: number;
  size: number;
  release: number;
  vx: number;
  vz: number;
  slide: number;
}

function debrisRocks(cells: readonly Cell[]): Rock[] {
  return cells.flatMap((cell) =>
    Array.from({ length: DEBRIS_PER_CELL }, (_, k) => {
      const seed = cell.index * 31 + k;
      const corner = cell.points[Math.floor(hash(seed + 1) * cell.points.length)];
      const t = 0.2 + 0.7 * hash(seed + 2);
      const x = cell.centre[0] + (corner[0] - cell.centre[0]) * t;
      const y = cell.centre[1] + (corner[1] - cell.centre[1]) * t;
      return {
        x,
        y,
        z: -PORTAL.plugRecess,
        size: 0.1 + 0.25 * hash(seed + 3) ** 2,
        release: cell.release + 0.12 * hash(seed + 4),
        vx: (x - cell.centre[0]) * 0.35,
        vz: DRIFT_M_PER_S * (0.7 + 0.9 * hash(seed + 5)),
        slide: 0.4 + 1.6 * hash(seed + 6),
      };
    }),
  );
}

export interface DebrisUnit {
  root: Group;
  update(state: AssemblyState): void;
}

export function buildDebris(
  context: PartContext,
  material: Material,
  cells: readonly Cell[],
): DebrisUnit {
  const debris = debrisRocks(cells);
  const count = LUMP_SEEDS.length + debris.length + HEAP_ROCKS;
  const rocks = instancedOf(context, rockGeometry(), material, count);
  rocks.instanceMatrix.setUsage(DynamicDrawUsage);
  rocks.frustumCulled = false;
  const heap = meshOf(context, heapGeometry(), material);
  heap.position.y = FLOOR;
  const root = new Group();
  root.add(rocks, heap);
  const matrix = new Matrix4();
  const rotation = new Quaternion();
  const euler = new Euler();
  const position = new Vector3();
  const scale = new Vector3();
  let slot = 0;

  const place = (
    seed: number,
    x: number,
    y: number,
    z: number,
    size: number,
    turn: number,
  ): void => {
    euler.set(
      hash(seed) * 6 + turn * (1 + hash(seed + 1)),
      hash(seed + 2) * 6 + turn * 0.7,
      hash(seed + 3) * 6,
    );
    rotation.setFromEuler(euler);
    const stretch = 0.8 + 0.5 * hash(seed + 4);
    scale.set(size * stretch, size * (0.7 + 0.3 * hash(seed + 5)), size / stretch);
    matrix.compose(position.set(x, y, z), rotation, scale);
    rocks.setMatrixAt(slot++, matrix);
  };

  function placeLump(seedIndex: number, lump: Lump, heapNow: HeapState, s: number): void {
    const seed = LUMP_SEEDS[seedIndex];
    const fall = Math.sqrt((2 * Math.max(0, seed.y - FLOOR - seed.size / 2)) / GRAVITY);
    const settled = smooth(0, ROLL_S, lump.spin - fall);
    const [x, modelY, modelZ] = lump.position;
    const z = modelZ + (0.6 + 1.8 * hash(seedIndex + 40)) * settled;
    const rest = heapTop(heapNow, x, z) + lump.size * 0.3;
    const turn = Math.min(lump.spin, fall + ROLL_S) * (1.5 + 2 / seed.size);
    place(seedIndex + 7000, x, Math.max(modelY, rest), z, lump.size, s < seed.release ? 0 : turn);
  }

  function update(state: AssemblyState): void {
    const s = state.phase;
    const heapNow = heapScale(state.run.plug.heap);
    heap.visible = state.run.plug.heap > 0.001;
    heap.scale.set(heapNow.width, Math.max(heapNow.height, 1e-3), heapNow.width);
    slot = 0;
    let lumpIndex = 0;
    LUMP_SEEDS.forEach((seed, i) => {
      const lump = s >= seed.release ? state.run.lumps[lumpIndex++] : undefined;
      if (lump && lump.size > 0.01) placeLump(i, lump, heapNow, s);
      else place(i, 0, 0, 0, 0, 0);
    });
    const shrink = s < HEAP_CLEAR_S[0] ? 1 : state.run.plug.heap;
    debris.forEach((rock, i) => {
      const since = s - rock.release;
      if (since < 0 || shrink < 0.01) return place(i, 0, 0, 0, 0, 0);
      const drop = Math.max(0, rock.y - heapTop(heapNow, rock.x, rock.z + rock.vz) - rock.size / 2);
      const fall = Math.sqrt((2 * drop) / GRAVITY);
      const flight = Math.min(since, fall);
      const slide = rock.slide * smooth(0, 0.7, since - fall);
      const x = rock.x + rock.vx * flight;
      const z = rock.z + rock.vz * flight + slide;
      const y = Math.max(
        rock.y - 0.5 * GRAVITY * flight * flight,
        heapTop(heapNow, x, z) + rock.size * 0.3,
      );
      place(i + 3000, x, y, z, rock.size * shrink, Math.min(since, fall + 0.7) * 4);
    });
    for (let i = 0; i < HEAP_ROCKS; i++) {
      const threshold = 0.15 + 0.85 * hash(i + 1200);
      const shown = state.run.plug.heap > threshold;
      const x = (hash(i + 1300) - 0.5) * 2 * HEAP.halfWidth * 0.85 * heapNow.width;
      const z = (HEAP.out * 0.9 * hash(i + 1400) ** 1.4 - 0.3) * heapNow.width;
      const size = 0.2 + 0.6 * hash(i + 1500) ** 2;
      place(i + 5000, x, heapTop(heapNow, x, z) + size * 0.15, z, shown ? size : 0, 0);
    }
    rocks.instanceMatrix.needsUpdate = true;
  }

  return { root, update };
}
