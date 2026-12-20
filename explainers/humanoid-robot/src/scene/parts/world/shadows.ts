import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Mesh,
  MeshBasicMaterial,
  NoColorSpace,
  Quaternion,
  Vector3,
} from 'three';
import type { Texture } from 'three';
import { clamp, smoothstep } from '@core/math';
import type {
  AssemblyState,
  Point,
  SegmentTransform,
  Side,
  SkeletonTransforms,
} from '../../../ids';
import { FIXTURE } from '../../../model/layout';
import { FOOT } from '../../../model/skeleton';
import { owned, WORLD_GROUP } from '../context';
import type { PartContext } from '../context';
import { painted } from './canvas';
import { CART } from './cart';
import { STATIONS } from './hall';

interface Decal {
  x: number;
  z: number;
  y: number;
  yaw: number;
  length: number;
  width: number;
  alpha: number;
}

const TEXTURE = { size: 64, core: 9 } as const;
const LIFT = 0.002;
const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;
const FOOT_MARGIN = 0.085;
const HEEL: Point = [0, FOOT.soleY, FOOT.heelZ];
const TOE_TIP: Point = [0, FOOT.soleY - FOOT.toeHingeY, FOOT.toeTipZ - FOOT.toeHingeZ];
const WALKER_FEET = { strength: 0.95, fade: 0.25 } as const;
const HANGING_FEET = { strength: 0.42, fade: 0.55 } as const;
const BODY = { length: 0.75, width: 0.62, alpha: 0.42 } as const;
const PLATE_MARGIN = 0.28;
const STATIC_ALPHA = 0.75;
const SIDES: readonly Side[] = ['left', 'right'];

function softRect(): Texture {
  const { size, core } = TEXTURE;
  const half = size / 2;
  const fall = half - core;
  const texture = painted(size, size, (paint) => {
    const pixels = paint.createImageData(size, size);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const dx = Math.max(Math.abs(x + 0.5 - half) - core, 0);
        const dy = Math.max(Math.abs(y + 0.5 - half) - core, 0);
        const fade = 1 - smoothstep(Math.hypot(dx, dy) / fall);
        pixels.data[(y * size + x) * 4 + 3] = Math.round(255 * fade);
      }
    }
    paint.putImageData(pixels, 0, 0);
  });
  texture.colorSpace = NoColorSpace;
  return texture;
}

const lookup = {
  quaternion: new Quaternion(),
  offset: new Vector3(),
  heel: new Vector3(),
  tip: new Vector3(),
};

function worldPoint(transform: SegmentTransform, local: Point, out: Vector3): Vector3 {
  lookup.quaternion.set(...transform.quaternion);
  return out
    .set(...local)
    .applyQuaternion(lookup.quaternion)
    .add(lookup.offset.set(...transform.position));
}

function footDecal(
  skeleton: SkeletonTransforms,
  side: Side,
  floor: number,
  look: { strength: number; fade: number },
): Decal {
  const heel = worldPoint(skeleton[`${side}Foot`], HEEL, lookup.heel);
  const tip = worldPoint(skeleton[`${side}Toe`], TOE_TIP, lookup.tip);
  const lift = clamp((Math.min(heel.y, tip.y) - floor) / look.fade, 0, 1);
  const grow = 1 + lift;
  const [dx, dz] = [tip.x - heel.x, tip.z - heel.z];
  return {
    x: (heel.x + tip.x) / 2,
    z: (heel.z + tip.z) / 2,
    y: floor,
    yaw: Math.atan2(dx, dz),
    length: (Math.hypot(dx, dz) + 2 * FOOT_MARGIN) * grow,
    width: (FOOT.width + 2 * FOOT_MARGIN) * grow,
    alpha: look.strength * (1 - lift) * (1 - lift),
  };
}

function plateDecal(x: number, z: number): Decal {
  const { plateWidth, plateDepth } = FIXTURE;
  return {
    x,
    z,
    y: 0,
    yaw: 0,
    length: plateDepth + PLATE_MARGIN,
    width: plateWidth + PLATE_MARGIN,
    alpha: STATIC_ALPHA,
  };
}

const STATIC: readonly Decal[] = [
  plateDecal(0, FIXTURE.postZ),
  ...STATIONS.map(({ x, z }) => plateDecal(x, z)),
  {
    x: CART.x,
    z: CART.z,
    y: 0,
    yaw: CART.yaw,
    length: CART.depth + 0.2,
    width: CART.width + 0.2,
    alpha: STATIC_ALPHA,
  },
];

function dynamicDecals({ reading }: AssemblyState): Decal[] {
  const { skeleton, unfinished } = reading;
  const [px, , pz] = skeleton.pelvis.position;
  return [
    { x: px, z: pz, y: 0, yaw: 0, ...BODY },
    ...SIDES.map((side) => footDecal(skeleton, side, 0, WALKER_FEET)),
    ...SIDES.map((side) =>
      footDecal(unfinished.skeleton, side, FIXTURE.plateThickness, HANGING_FEET),
    ),
  ];
}

const DYNAMIC_COUNT = 5;

function writeDecal(geometry: BufferGeometry, index: number, decal: Decal): void {
  const position = geometry.getAttribute('position') as BufferAttribute;
  const color = geometry.getAttribute('color') as BufferAttribute;
  const [sin, cos] = [Math.sin(decal.yaw), Math.cos(decal.yaw)];
  CORNERS.forEach(([a, b], corner) => {
    const [lx, lz] = [(a * decal.width) / 2, (b * decal.length) / 2];
    const vertex = index * 4 + corner;
    position.setXYZ(
      vertex,
      decal.x + lx * cos + lz * sin,
      decal.y + LIFT,
      decal.z - lx * sin + lz * cos,
    );
    color.setXYZW(vertex, 1, 1, 1, decal.alpha);
  });
  position.needsUpdate = true;
  color.needsUpdate = true;
}

function decalGeometry(count: number): BufferGeometry {
  const geometry = new BufferGeometry();
  const index: number[] = [];
  const uv: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const base = i * 4;
    index.push(base, base + 2, base + 1, base, base + 3, base + 2);
    CORNERS.forEach(([a, b]) => uv.push((a + 1) / 2, (b + 1) / 2));
  }
  geometry.setIndex(index);
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 12), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(count * 16), 4));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  (geometry.getAttribute('position') as BufferAttribute).setUsage(DynamicDrawUsage);
  return geometry;
}

export interface Shadows {
  readonly mesh: Mesh;
  follow(state: AssemblyState): void;
}

export function buildShadows(context: PartContext): Shadows {
  const geometry = context.tracker.track(decalGeometry(DYNAMIC_COUNT + STATIC.length));
  STATIC.forEach((decal, i) => writeDecal(geometry, DYNAMIC_COUNT + i, decal));
  const material = new MeshBasicMaterial({
    color: '#000',
    map: context.tracker.track(softRect()),
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new Mesh(geometry, owned(context, WORLD_GROUP, material));
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return {
    mesh,
    follow(state) {
      dynamicDecals(state).forEach((decal, i) => writeDecal(geometry, i, decal));
    },
  };
}
