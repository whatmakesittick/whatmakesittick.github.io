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
import type { BufferGeometry, InstancedMesh, Texture } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { AssemblyState } from '../../../ids';
import { THEME } from '../../../theme';
import { instancedOf, meshOf, owned } from '../context';
import type { PartContext } from '../context';
import { CLOD_KIND, HEAP, clearedAt, clodPose, heapScale, heapShape, heapTop } from './clods';
import type { Clod, ClodKind, HeapState } from './clods';
import { hash, metreUv, rgb, shade, smooth, tint } from './geometry';
import type { Rgb } from './geometry';
import type { ShaftMaterials } from './finishes';
import { FLOOR } from './pieces';

const HEAP_CHUNKS = 34;
const HEAP_CRUMBS = 70;
const HEAP_SHADOW = { width: 12.5, depth: 9, opacity: 0.6 } as const;
const HEAD_SHADOW = { width: 15, wallHeight: 9, opacity: 0.55, from: 0.8, full: -3 } as const;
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
    const tone = 0.8 + 0.35 * hash(p.x * 13 + p.y * 7 + p.z * 3);
    return faceTone && p.z > 0.3 ? shade(face, 0.85 + 0.15 * tone) : wetColour(tone);
  });
}

function heapGeometry(): BufferGeometry {
  const width = HEAP.halfWidth * 2 + 1.4;
  const depth = HEAP.out + 2.2;
  const geometry = new PlaneGeometry(width, depth, 44, 30).rotateX(-Math.PI / 2);
  geometry.translate(0, 0, depth / 2 - 1.2);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const [x, z] = [position.getX(i), position.getZ(i)];
    const grain = 0.09 * hash(Math.round(x * 4) * 3.1 + Math.round(z * 4) * 7.7);
    position.setY(i, heapShape(x, z) - 0.08 + grain);
  }
  geometry.computeVertexNormals();
  const tinted = tint(geometry, (p) =>
    wetColour(0.78 + 0.3 * smooth(0, 1.8, p.y) + 0.22 * hash(p.x * 5 + p.z * 11)),
  );
  return metreUv(tinted, 3);
}

function shadowDecal(context: PartContext, texture: Texture, plane: BufferGeometry) {
  const material = owned(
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
    const spread = big ? 1 : 1.5;
    return {
      x: (hash(k + 1) - 0.5) * 2 * HEAP.halfWidth * spread,
      z: (HEAP.out * spread * hash(k + 2) ** 1.2 - 0.2) * 1.05,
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
  heap.position.y = FLOOR;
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

  const place = (
    mesh: InstancedMesh,
    kind: ClodKind,
    at: readonly [number, number, number],
    angles: readonly [number, number, number],
    size: readonly [number, number, number],
  ): void => {
    euler.set(angles[0], angles[1], angles[2], 'YXZ');
    rotation.setFromEuler(euler);
    matrix.compose(position.set(...at), rotation, scale.set(...size));
    mesh.setMatrixAt(slots[kind]++, matrix);
  };

  function placeClod(clod: Clod, s: number, heapNow: HeapState, keep: number): void {
    const mesh = meshes[clod.kind];
    const since = s - clod.release;
    if (since < 0 || keep < 0.01) return place(mesh, clod.kind, [0, 0, 0], [0, 0, 0], [0, 0, 0]);
    const pose = clodPose(clod, since, heapNow);
    const size = clod.size.map((v) => v * keep) as [number, number, number];
    place(
      mesh,
      clod.kind,
      [pose.x, pose.y, pose.z],
      [pose.pitch, clod.yaw * Math.min(1, since / 0.6), pose.roll],
      size,
    );
  }

  function placeResting(kind: ClodKind, heapNow: HeapState, fraction: number, keep: number) {
    resting[kind].forEach((rock, i) => {
      const shown = fraction > rock.threshold && keep > 0.01;
      const x = rock.x * Math.max(heapNow.width, 0.4);
      const z = rock.z * Math.max(heapNow.width, 0.4);
      const size = shown ? rock.size * keep : 0;
      const y = heapTop(heapNow, x, z) + size * rock.flat * 0.3;
      const turn = hash(i + kind * 50) * 6;
      place(
        meshes[kind],
        kind,
        [x, y, z],
        [0.3 * hash(i + 9), turn, 0.2 * hash(i + 11)],
        [size * 1.3, size * rock.flat, size],
      );
    });
  }

  function update(state: AssemblyState): void {
    const s = state.phase;
    const fraction = state.run.plug.heap;
    const heapNow = heapScale(fraction);
    const keep = 1 - clearedAt(s);
    heap.visible = fraction > 0.001;
    heap.scale.set(heapNow.width, Math.max(heapNow.height, 1e-3), heapNow.width);
    shadow.mesh.visible = heap.visible;
    shadow.mesh.scale.set(0.5 + 0.5 * heapNow.width, 1, 0.5 + 0.5 * heapNow.width);
    shadow.material.opacity = HEAP_SHADOW.opacity * Math.min(1, fraction * 3);
    head.update(state.run.distance);
    slots.fill(0);
    clods.forEach((clod) => placeClod(clod, s, heapNow, keep));
    placeResting(CLOD_KIND.chunk, heapNow, fraction, keep);
    placeResting(CLOD_KIND.crumb, heapNow, fraction, keep);
    meshes.forEach((mesh) => (mesh.instanceMatrix.needsUpdate = true));
  }

  return { root, update };
}
