import {
  Color,
  DynamicDrawUsage,
  Euler,
  Group,
  IcosahedronGeometry,
  Matrix4,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from 'three';
import type { BufferGeometry, Texture } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { registered, meshOf } from '@core/scene/meshes';
import type { AssemblyState } from '../../../ids';
import { HEAP_CLEAR_S } from '../../../model/breakthrough';
import { THEME } from '../../../theme';
import { instancedOf } from '../context';
import type { PartContext } from '../context';
import {
  CLOD_KIND,
  HEAP,
  clearedAt,
  clodPose,
  heapReach,
  heapScale,
  heapShape,
  heapTop,
} from './clods';
import type { Clod, ClodKind, HeapState } from './clods';
import { hash, metreUv, rgb, shade, smooth, tint } from './geometry';
import type { Rgb } from './geometry';
import type { ShaftMaterials } from './finishes';
import { FLOOR } from './pieces';

const HEAP_CHUNKS = 34;
const HEAP_CRUMBS = 70;
const HEAP_LIFT = 0.02;
const STAIN = 0.1;
const WINDOW_LEAD_S = 0.1;
const OFF_HEAP_SHRINK = 0.5;
const HEAP_SHADOW = { width: 12.5, depth: 9, opacity: 0.8 } as const;
const HEAD_SHADOW = { width: 15, wallHeight: 9, opacity: 0.73, from: 0.8, full: -3 } as const;
const DETAIL: Record<ClodKind, number> = { 0: 2, 1: 1, 2: 0 };
const BROWN: Rgb = [1, 0.9, 0.76];

export function wetColour(scale = 1): Rgb {
  const base = rgb(THEME.strengthened, 0.68 * scale);
  return [base[0] * BROWN[0], base[1] * BROWN[1], base[2] * BROWN[2]];
}

function clodGeometry(detail: number, faceTone: boolean): BufferGeometry {
  const geometry = new IcosahedronGeometry(0.5, detail);
  const position = geometry.attributes.position;
  const point = new Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    const key =
      Math.round(point.x * 97) * 1.3 +
      Math.round(point.y * 89) * 2.9 +
      Math.round(point.z * 83) * 4.7;
    const wobble = 0.12 * Math.sin(point.x * 7 + point.y * 5) * Math.sin(point.z * 6 - point.y * 4);
    point.multiplyScalar(0.74 + 0.3 * hash(key) + wobble);
    position.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.computeVertexNormals();
  const face = rgb(THEME.strengthened, 1.05);
  return tint(geometry, (p) => {
    const tone = hash(p.x * 13 + p.y * 7 + p.z * 3);
    return faceTone && p.z > 0.3 ? shade(face, 0.8 + 0.14 * tone) : wetColour(0.8 + 0.3 * tone);
  });
}

function heapGeometry(): BufferGeometry {
  const width = HEAP.halfWidth * 2 + 1.4;
  const depth = HEAP.out + 2.2;
  const geometry = new PlaneGeometry(width, depth, 64, 44).rotateX(-Math.PI / 2);
  geometry.translate(0, 0, depth / 2 - 1.2);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const [x, z] = [position.getX(i), position.getZ(i)];
    const rise = heapShape(x, z);
    const grain = 0.08 * hash(Math.round(x * 4) * 3.1 + Math.round(z * 4) * 7.7);
    const skirt = heapReach(x, z) < 1 + STAIN ? 0 : -0.5;
    position.setY(i, rise > 0 ? rise + grain * smooth(0, 0.4, rise) : skirt);
  }
  geometry.computeVertexNormals();
  const tinted = tint(geometry, (p) =>
    p.y < 0.01
      ? wetColour(0.24)
      : wetColour(0.42 + 0.4 * smooth(0, HEAP.height, p.y) + 0.12 * hash(p.x * 5 + p.z * 11)),
  );
  return metreUv(tinted, 3);
}

function shadowDecal(context: PartContext, texture: Texture, plane: BufferGeometry) {
  const material = registered(
    context,
    UNDIMMED_GROUP,
    new MeshBasicMaterial({
      color: new Color(0, 0, 0),
      map: texture,
      transparent: true,
      depthWrite: false,
    }),
  );
  return { mesh: meshOf(context, plane, material), material };
}

function headShadows(context: PartContext, texture: Texture) {
  const floor = shadowDecal(
    context,
    texture,
    new PlaneGeometry(HEAD_SHADOW.width, 1).rotateX(-Math.PI / 2).translate(0, FLOOR + 0.035, 0.5),
  );
  const wall = shadowDecal(
    context,
    texture,
    new PlaneGeometry(HEAD_SHADOW.width, HEAD_SHADOW.wallHeight).translate(0, FLOOR, 0.05),
  );
  return {
    meshes: [floor.mesh, wall.mesh],
    update(distance: number) {
      const shown = smooth(HEAD_SHADOW.from, HEAD_SHADOW.full, distance);
      floor.mesh.visible = wall.mesh.visible = shown > 0.01;
      floor.material.opacity = wall.material.opacity = HEAD_SHADOW.opacity * shown;
      floor.mesh.scale.z = Math.max(1, 2 - distance);
    },
  };
}

interface Resting {
  x: number;
  z: number;
  size: number;
  threshold: number;
  flat: number;
}

function restingRocks(count: number, seed: number, big: boolean): Resting[] {
  return Array.from({ length: count }, (_, i) => {
    const k = seed + i * 7;
    const spread = big ? 0.85 : 1.15;
    return {
      x: (hash(k + 1) - 0.5) * 2 * HEAP.halfWidth * spread,
      z: HEAP.out * spread * hash(k + 2) ** (big ? 1.8 : 1.2),
      size: big ? 0.45 + 0.9 * hash(k + 3) ** 1.5 : 0.1 + 0.28 * hash(k + 3) ** 2,
      threshold: 0.1 + 0.85 * hash(k + 4),
      flat: big ? 0.45 + 0.4 * hash(k + 5) : 0.8,
    };
  });
}

export interface DebrisUnit {
  root: Group;
  update(state: AssemblyState): void;
}

export function buildDebris(
  context: PartContext,
  materials: ShaftMaterials,
  clods: readonly Clod[],
): DebrisUnit {
  const resting: Record<ClodKind, Resting[]> = {
    0: [],
    1: restingRocks(HEAP_CHUNKS, 1200, true),
    2: restingRocks(HEAP_CRUMBS, 1700, false),
  };
  const meshes = ([0, 1, 2] as ClodKind[]).map((kind) => {
    const count = clods.filter((clod) => clod.kind === kind).length + resting[kind].length;
    const mesh = instancedOf(
      context,
      clodGeometry(DETAIL[kind], kind !== CLOD_KIND.crumb),
      materials.wet,
      count,
    );
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    return mesh;
  });
  const heap = meshOf(context, heapGeometry(), materials.wet);
  heap.position.y = FLOOR + HEAP_LIFT;
  const shadow = shadowDecal(
    context,
    materials.softTexture,
    new PlaneGeometry(HEAP_SHADOW.width, HEAP_SHADOW.depth)
      .rotateX(-Math.PI / 2)
      .translate(0, FLOOR + 0.03, 2),
  );
  const head = headShadows(context, materials.softTexture);
  const root = new Group();
  root.add(...meshes, heap, shadow.mesh, ...head.meshes);
  const matrix = new Matrix4();
  const rotation = new Quaternion();
  const euler = new Euler();
  const position = new Vector3();
  const scale = new Vector3();
  const slots = [0, 0, 0];
  const window = [Math.min(...clods.map((clod) => clod.release)) - WINDOW_LEAD_S, HEAP_CLEAR_S[1]];
  let written = Number.NaN;

  const commit = (kind: ClodKind): void => {
    rotation.setFromEuler(euler);
    matrix.compose(position, rotation, scale);
    meshes[kind].setMatrixAt(slots[kind]++, matrix);
  };

  function placeClod(clod: Clod, s: number, heapNow: HeapState, keep: number): void {
    const since = s - clod.release;
    if (since < 0 || keep < 0.01) {
      scale.set(0, 0, 0);
      return commit(clod.kind);
    }
    const pose = clodPose(clod, since, heapNow);
    const off = pose.landed
      ? 1 - OFF_HEAP_SHRINK * smooth(0.95, 1.3, heapReach(pose.x, pose.z))
      : 1;
    const k = keep * off;
    position.set(pose.x, pose.y, pose.z);
    euler.set(pose.pitch, clod.yaw * Math.min(1, since / 0.6), pose.roll, 'YXZ');
    scale.set(clod.size[0] * k, clod.size[1] * k, clod.size[2] * k);
    commit(clod.kind);
  }

  function placeResting(kind: ClodKind, heapNow: HeapState, fraction: number, keep: number) {
    resting[kind].forEach((rock, i) => {
      const shown = fraction > rock.threshold && keep > 0.01;
      const x = rock.x * Math.max(heapNow.width, 0.4);
      const z = rock.z * Math.max(heapNow.width, 0.4);
      const size = shown ? rock.size * keep : 0;
      position.set(x, heapTop(heapNow, x, z) + size * rock.flat * 0.3, z);
      euler.set(0.3 * hash(i + 9), hash(i + kind * 50) * 6, 0.2 * hash(i + 11), 'YXZ');
      scale.set(size * 1.3, size * rock.flat, size);
      commit(kind);
    });
  }

  function placeAll(s: number, heapNow: HeapState, fraction: number): void {
    const keep = 1 - clearedAt(s);
    slots.fill(0);
    clods.forEach((clod) => placeClod(clod, s, heapNow, keep));
    placeResting(CLOD_KIND.chunk, heapNow, fraction, keep);
    placeResting(CLOD_KIND.crumb, heapNow, fraction, keep);
    meshes.forEach((mesh) => (mesh.instanceMatrix.needsUpdate = true));
  }

  function update(state: AssemblyState): void {
    const fraction = state.run.plug.heap;
    const heapNow = heapScale(fraction);
    heap.visible = fraction > 0.001;
    heap.scale.set(heapNow.width, Math.max(heapNow.height, 1e-3), heapNow.width);
    shadow.mesh.visible = heap.visible;
    shadow.mesh.scale.set(0.5 + 0.5 * heapNow.width, 1, 0.5 + 0.5 * heapNow.width);
    shadow.material.opacity = HEAP_SHADOW.opacity * Math.min(1, fraction * 3);
    head.update(state.run.distance);
    const s = Math.min(Math.max(state.phase, window[0]), window[1]);
    if (s === written) return;
    written = s;
    placeAll(s, heapNow, fraction);
  }

  return { root, update };
}
