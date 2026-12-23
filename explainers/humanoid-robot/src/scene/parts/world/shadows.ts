import {
  BufferAttribute,
  DynamicDrawUsage,
  Mesh,
  MeshBasicMaterial,
  NoColorSpace,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from 'three';
import type { BufferGeometry, Texture } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, smoothstep } from '@core/math';
import { registered } from '@core/scene/meshes';
import type { AssemblyState, Point, SegmentTransform, Side } from '../../../ids';
import { FIXTURE } from '../../../model/layout';
import { FOOT } from '../../../model/skeleton';
import { WORLD_GROUP } from '../context';
import type { PartContext } from '../context';
import { painted } from './canvas';
import { CART } from './cart';
import { STATIONS } from './hall';

type Write = (
  index: number,
  x: number,
  z: number,
  yaw: number,
  length: number,
  width: number,
  alpha: number,
  y?: number,
) => void;

const TEXTURE_SIZE = 64;
const TEXTURE_CORE = 9;
const LIFT = 0.002;
const CORNERS = [
  [1, -1],
  [1, 1],
  [-1, -1],
  [-1, 1],
] as const;
const FOOT_MARGIN = 0.085;
const HEEL: Point = [0, FOOT.soleY, FOOT.heelZ];
const TOE_TIP: Point = [0, FOOT.soleY - FOOT.toeHingeY, FOOT.toeTipZ - FOOT.toeHingeZ];
const FEET = [
  [0, 0.95, 0.25],
  [FIXTURE.plateThickness, 0.42, 0.55],
] as const;
const BODY_ALPHA = 0.42;
const PLATE_MARGIN = 0.28;
const CART_MARGIN = 0.2;
const STATIC_ALPHA = 0.75;
const SIDES: readonly Side[] = ['left', 'right'];
const DYNAMIC_COUNT = 5;

function softRect(): Texture {
  const core = TEXTURE_CORE;
  const half = TEXTURE_SIZE / 2;
  const texture = painted(TEXTURE_SIZE, TEXTURE_SIZE, (paint, size) => {
    const pixels = paint.createImageData(size, size);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const dx = Math.max(Math.abs(x + 0.5 - half) - core, 0);
        const dy = Math.max(Math.abs(y + 0.5 - half) - core, 0);
        const fade = 1 - smoothstep(Math.hypot(dx, dy) / (half - core));
        pixels.data[(y * size + x) * 4 + 3] = Math.round(255 * fade);
      }
    }
    paint.putImageData(pixels, 0, 0);
  });
  texture.colorSpace = NoColorSpace;
  return texture;
}

const quaternion = new Quaternion();
const offset = new Vector3();
const heel = new Vector3();
const tip = new Vector3();

function worldPoint({ position, quaternion: turn }: SegmentTransform, local: Point, out: Vector3) {
  return out
    .set(...local)
    .applyQuaternion(quaternion.set(...turn))
    .add(offset.set(...position));
}

function decals(count: number): BufferGeometry {
  const geometry = mergeGeometries(Array.from({ length: count }, () => new PlaneGeometry()));
  (geometry.getAttribute('position') as BufferAttribute).setUsage(DynamicDrawUsage);
  return geometry.setAttribute('color', new BufferAttribute(new Float32Array(count * 16), 4));
}

function writer(geometry: BufferGeometry): Write {
  const position = geometry.getAttribute('position') as BufferAttribute;
  const color = geometry.getAttribute('color') as BufferAttribute;
  return (index, x, z, yaw, length, width, alpha, y = 0) => {
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    CORNERS.forEach(([a, b], corner) => {
      const [lx, lz] = [(a * width) / 2, (b * length) / 2];
      const vertex = index * 4 + corner;
      position.setXYZ(vertex, x + lx * cos + lz * sin, y + LIFT, z - lx * sin + lz * cos);
      color.setXYZW(vertex, 1, 1, 1, alpha);
    });
    position.needsUpdate = true;
    color.needsUpdate = true;
  };
}

export function buildShadows(context: PartContext) {
  const { plateWidth, plateDepth, postZ } = FIXTURE;
  const plate = [plateDepth + PLATE_MARGIN, plateWidth + PLATE_MARGIN] as const;
  const fixed: (readonly [x: number, z: number, yaw: number, length: number, width: number])[] = [
    [0, postZ, 0, ...plate],
    ...STATIONS.map(({ x, z }) => [x, z, 0, ...plate] as const),
    [CART.x, CART.z, CART.yaw, CART.depth + CART_MARGIN, CART.width + CART_MARGIN],
  ];
  const geometry = context.tracker.track(decals(DYNAMIC_COUNT + fixed.length));
  const write = writer(geometry);
  fixed.forEach((decal, i) => write(DYNAMIC_COUNT + i, ...decal, STATIC_ALPHA));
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
  const mesh = new Mesh(geometry, registered(context, WORLD_GROUP, material));
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return {
    mesh,
    follow({ reading }: AssemblyState): void {
      const [px, , pz] = reading.skeleton.pelvis.position;
      write(0, px, pz, 0, 0.75, 0.62, BODY_ALPHA);
      [reading.skeleton, reading.unfinished.skeleton].forEach((skeleton, figure) => {
        const [floor, strength, fade] = FEET[figure];
        SIDES.forEach((side, i) => {
          worldPoint(skeleton[`${side}Foot`], HEEL, heel);
          worldPoint(skeleton[`${side}Toe`], TOE_TIP, tip);
          const lift = clamp((Math.min(heel.y, tip.y) - floor) / fade, 0, 1);
          const grow = 1 + lift;
          const [dx, dz] = [tip.x - heel.x, tip.z - heel.z];
          write(
            1 + figure * 2 + i,
            (heel.x + tip.x) / 2,
            (heel.z + tip.z) / 2,
            Math.atan2(dx, dz),
            (Math.hypot(dx, dz) + 2 * FOOT_MARGIN) * grow,
            (FOOT.width + 2 * FOOT_MARGIN) * grow,
            strength * (1 - lift) * (1 - lift),
            floor,
          );
        });
      });
    },
  };
}
