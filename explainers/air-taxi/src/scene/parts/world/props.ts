import {
  AdditiveBlending,
  CatmullRomCurve3,
  CylinderGeometry,
  Float32BufferAttribute,
  BufferGeometry,
  Group,
  MeshStandardMaterial,
  Points,
  PointsMaterial,
  TubeGeometry,
  Vector3,
} from 'three';
import type { Scheme } from '@core/theme';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { MaterialFinish } from '@core/scene/materials';
import { registered } from '@core/scene/meshes';
import { WORLD_GROUP, materialOf } from '../context';
import type { PartContext } from '../context';
import { merge, post, slab } from './kit';
import type { Point3 } from './kit';

export const FINISH = {
  white: { color: '#ecebe6', roughness: 0.55 },
  concrete: { color: '#b8b3a9', roughness: 0.85 },
  parapet: { color: '#b4b8bb', roughness: 0.8 },
  dark: { color: '#25282c', roughness: 0.55 },
  glass: { color: '#1a2731', roughness: 0.06, metalness: 0.5 },
  gold: { color: '#c9a04f', roughness: 0.28, metalness: 0.9 },
  yellow: { color: '#e9b52c', roughness: 0.5 },
  orange: { color: '#ff6a1f', roughness: 0.7 },
  red: { color: '#c2271f', roughness: 0.5 },
  light: { color: '#c9ffe0', emissive: '#38ff86', emissiveIntensity: 2.5 },
} as const satisfies Record<string, MaterialFinish>;

export type FinishName = keyof typeof FINISH;

export function finish(context: PartContext, name: FinishName): MeshStandardMaterial {
  return materialOf(context, 'vertiport', FINISH[name]);
}

const INTERIOR: Readonly<Record<Scheme, { color: string; strength: number }>> = {
  dark: { color: '#ffb877', strength: 0.85 },
  light: { color: '#2c3d4c', strength: 0.4 },
};

export function litGlass(context: PartContext): MeshStandardMaterial {
  return registered(context, 'vertiport', new MeshStandardMaterial(FINISH.glass));
}

export function lightInterior(material: MeshStandardMaterial, scheme: Scheme): void {
  material.emissive.set(INTERIOR[scheme].color);
  material.emissiveIntensity = INTERIOR[scheme].strength;
}

export function rounded(size: Point3, radius: number, [x, y, z]: Point3): BufferGeometry {
  return new RoundedBoxGeometry(size[0], size[1], size[2], 2, radius).translate(
    x,
    y + size[1] / 2,
    z,
  );
}

export function windsock(
  [x, y, z]: Point3,
  yaw: number,
): { pole: BufferGeometry; sock: BufferGeometry } {
  const sock = new CylinderGeometry(0.28, 0.12, 1.6, 10, 1, true)
    .rotateZ(Math.PI / 2 - 0.25)
    .rotateY(yaw);
  sock.translate(x + Math.cos(yaw) * 0.85, y + 4.6, z - Math.sin(yaw) * 0.85);
  return { pole: post([x, y, z], 5, 0.05), sock };
}

export function cart(context: PartContext, [x, y, z]: Point3, yaw: number): Group {
  const group = new Group();
  const body = [
    slab([-1.2, 0.25, -0.6], [1.2, 0.75, 0.6]),
    slab([-1.2, 0.75, -0.6], [-0.3, 1.25, 0.6]),
    slab([0.6, 0.75, -0.5], [1.2, 1.0, 0.5]),
  ];
  const frame = [-0.95, 0.95].flatMap((px) =>
    [-0.5, 0.5].map((pz) => post([px, 0.75, pz], 1.2, 0.03)),
  );
  frame.push(slab([-1.1, 1.95, -0.62], [1.1, 2.02, 0.62]));
  const wheels = [-0.75, 0.75].flatMap((px) =>
    [-0.62, 0.62].map((pz) =>
      new CylinderGeometry(0.25, 0.25, 0.18, 12).rotateX(Math.PI / 2).translate(px, 0.25, pz),
    ),
  );
  group.add(
    merge(context, body, finish(context, 'yellow'), 'cart'),
    merge(context, [...frame, ...wheels], finish(context, 'dark'), 'cartFrame'),
  );
  group.position.set(x, y, z);
  group.rotation.y = yaw;
  return group;
}

export function charger(context: PartContext, [x, y, z]: Point3, plug: Point3): Group {
  const group = new Group();
  const cabinet = rounded([0.9, 1.9, 0.6], 0.08, [x, y, z]);
  const screen = slab([x - 0.3, y + 1.1, z + 0.3], [x + 0.3, y + 1.55, z + 0.32]);
  const curve = new CatmullRomCurve3([
    new Vector3(x, y + 0.6, z + 0.31),
    new Vector3(x, y + 0.05, z + 0.9),
    new Vector3((x + plug[0]) / 2, y + 0.05, (z + plug[2]) / 2 + 0.6),
    new Vector3(...plug),
  ]);
  group.add(
    merge(context, [cabinet], finish(context, 'white'), 'charger'),
    merge(
      context,
      [screen, new TubeGeometry(curve, 24, 0.035, 5)],
      finish(context, 'dark'),
      'cable',
    ),
  );
  return group;
}

export function glowPoints(
  context: PartContext,
  positions: readonly Point3[],
  color: string,
  size: number,
): Points {
  const geometry = context.tracker.track(new BufferGeometry());
  geometry.setAttribute('position', new Float32BufferAttribute(positions.flat(), 3));
  const material = registered(
    context,
    WORLD_GROUP,
    new PointsMaterial({
      color,
      size,
      map: context.textures.glow,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  );
  const points = new Points(geometry, material);
  points.name = 'glow';
  return points;
}
