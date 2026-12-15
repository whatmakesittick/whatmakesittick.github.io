import {
  AdditiveBlending,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Matrix4,
  ShaderMaterial,
  TorusGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry, InstancedMesh, Material, Object3D } from 'three';
import { smoothstep } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import type { PartId, VehicleReading } from '../../../ids';
import type { PlanPoint } from '../../geometry/engines';
import { Batch, instancedOf, namedGroup, owned } from '../context';
import type { PartContext } from '../context';
import { facets, lathe, onRing, slab, strut } from './shapes';
import type { Profile } from './shapes';
import { finish } from './steel';

export interface Bell {
  exit: number;
  length: number;
  throat: number;
  lift: number;
}

export interface Burn {
  set: readonly number[];
  off: number;
}

export interface BaySpec {
  part: PartId;
  bell: Bell;
  points: readonly PlanPoint[];
  gimballed: number;
  burns: readonly Burn[];
  plate: number;
  skirt: number;
  rings: readonly number[];
  ribs: { count: number; offset: number; from: number };
  extra?: { bell: Bell; points: readonly PlanPoint[] };
}

export interface VehicleBody {
  root: Object3D;
  anchors: readonly (readonly [PartId, Object3D])[];
  set(vehicle: VehicleReading, time: number): void;
  lit(): boolean;
}

export interface Bay {
  root: Object3D;
  set(throttles: readonly number[], time: number): void;
  lit(): boolean;
}

const SKIN = 0.03;
const WALL_GAP = 0.08;
const BELL_STEPS = 9;
const BELL_CURVE = 0.55;
const BELL_SEGMENTS = 32;
const GLOW_SEGMENTS = 18;
const GLOW_INSET = 0.94;
const GLOW_CAP = 1.12;
const AFTERGLOW_S = 2;
const SHADE = { inner: 0.1, lip: 0.5, bell: 0.72, exit: 0.5, chamber: 0.62 } as const;
const SHIELD = {
  rise: 0.35,
  collar: 0.5,
  tube: 0.07,
  tubeSegments: 6,
  collarSegments: 20,
  sink: 0.02,
} as const;
const CHAMBER = { radius: 0.3, neck: 0.12, height: 0.75, head: 0.44, top: 1.3 } as const;
const HARDWARE = {
  actuator: 0.07,
  feed: 0.11,
  reach: 0.5,
  grip: 0.35,
  width: 0.16,
  depth: 0.26,
} as const;
const HARDWARE_FINISH = {
  color: '#5d6066',
  metalness: 0.75,
  roughness: 0.5,
  envMapIntensity: 0.7,
} as const;
const SHIELD_FINISH = { color: '#34363a', metalness: 0.2, roughness: 0.8 } as const;
const BELL_FINISH = {
  color: '#a9adb3',
  metalness: 0.8,
  roughness: 0.38,
  vertexColors: true,
  envMapIntensity: 0.6,
} as const;

const GLOW_VERTEX = `
varying vec2 vGlow;
varying float vDepth;
void main() {
  vDepth = position.y;
  vGlow = vec2(0.0);
  #ifdef USE_INSTANCING_COLOR
    vGlow = instanceColor.rg;
  #endif
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`;

const GLOW_FRAGMENT = `
uniform float uTime;
varying vec2 vGlow;
varying float vDepth;
void main() {
  float deep = clamp(vDepth, 0.0, 1.0);
  float flicker = 0.9 + 0.1 * sin(uTime * 41.0 + vDepth * 9.0);
  vec3 burn = mix(vec3(1.0, 0.45, 0.14), vec3(0.85, 0.92, 1.0), deep * deep) * pow(deep, 2.5) * 3.5;
  vec3 after = vec3(1.0, 0.32, 0.07) * (0.12 + 0.88 * deep * deep);
  gl_FragColor = vec4(burn * vGlow.x * flicker + after * vGlow.y, 1.0);
  #include <colorspace_fragment>
}`;

function bellRadius(bell: Bell, depth: number): number {
  return bell.throat + (bell.exit - bell.throat) * depth ** BELL_CURVE;
}

function bellProfile(bell: Bell): { profile: Profile; shades: number[] } {
  const steps = Array.from({ length: BELL_STEPS + 1 }, (_, step) => step / BELL_STEPS);
  const ring = (depth: number, skin: number) =>
    [bellRadius(bell, depth) + skin, bell.length * (1 - depth)] as const;
  const inner = steps.map((depth) => ring(depth, -SKIN));
  const outer = [...steps].reverse().map((depth) => ring(depth, SKIN));
  const top = bell.length;
  const chamber: Profile = [
    [CHAMBER.radius, top + CHAMBER.neck],
    [CHAMBER.radius, top + CHAMBER.height],
    [CHAMBER.head, top + CHAMBER.height + CHAMBER.neck],
    [CHAMBER.head, top + CHAMBER.top],
    [0, top + CHAMBER.top + CHAMBER.neck],
  ];
  const profile: Profile = [[0, top + CHAMBER.neck * 2], ...inner, ...outer, ...chamber];
  const shades = [
    SHADE.inner,
    ...inner.map(() => SHADE.inner),
    ...outer.map((_, index) => SHADE.exit + ((SHADE.bell - SHADE.exit) * index) / BELL_STEPS),
    ...chamber.map(() => SHADE.chamber),
  ];
  shades[inner.length] = SHADE.lip;
  return { profile, shades };
}

function bellGeometry(bell: Bell): BufferGeometry {
  const { profile, shades } = bellProfile(bell);
  const geometry = lathe(profile, BELL_SEGMENTS);
  const count = geometry.getAttribute('position').count;
  const colours = new Float32Array(count * 3);
  for (let index = 0; index < count; index += 1) {
    colours.fill(shades[index % profile.length], index * 3, index * 3 + 3);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  return geometry;
}

function glowGeometry(bell: Bell): BufferGeometry {
  const steps = Array.from({ length: BELL_STEPS + 1 }, (_, step) => step / BELL_STEPS);
  const profile: Profile = [
    [0, GLOW_CAP],
    ...steps.map(
      (depth) => [(GLOW_INSET * bellRadius(bell, depth)) / bell.exit, 1 - depth] as const,
    ),
  ];
  return lathe(profile, GLOW_SEGMENTS);
}

function placeBells(mesh: InstancedMesh, bell: Bell, points: readonly PlanPoint[], scale = false) {
  const matrix = new Matrix4();
  points.forEach(([x, z], index) => {
    matrix.makeScale(scale ? bell.exit : 1, scale ? bell.length : 1, scale ? bell.exit : 1);
    matrix.setPosition(x, bell.lift, z);
    mesh.setMatrixAt(index, matrix);
  });
  return mesh;
}

function plateAt(spec: BaySpec, wall: number, radius: number): number {
  return spec.plate + SHIELD.rise * (1 - radius / wall);
}

function hardware(spec: BaySpec, wall: number): BufferGeometry[] {
  const { bell } = spec;
  const pieces: BufferGeometry[] = [];
  spec.points.forEach(([x, z], index) => {
    const azimuth = Math.atan2(z, x);
    const centre = new Vector3(x, 0, z);
    const at = (radius: number, turn: number, y: number) =>
      onRing(radius, azimuth + turn, y).add(centre);
    const onPlate = (radius: number, turn: number) => {
      const point = at(radius, turn, 0);
      point.y = plateAt(spec, wall, Math.hypot(point.x, point.z)) + SHIELD.sink;
      return point;
    };
    pieces.push(
      strut(
        at(CHAMBER.radius, Math.PI, bell.length + CHAMBER.height),
        onPlate(HARDWARE.grip, Math.PI),
        HARDWARE.feed,
      ),
      new TorusGeometry(SHIELD.collar, SHIELD.tube, SHIELD.tubeSegments, SHIELD.collarSegments)
        .rotateX(Math.PI / 2)
        .translate(x, plateAt(spec, wall, Math.hypot(x, z)) - SHIELD.sink, z),
    );
    if (index >= spec.gimballed) return;
    [-1, 1].forEach((side) =>
      pieces.push(
        strut(
          at(CHAMBER.radius, (side * Math.PI) / 2, bell.length + CHAMBER.neck * 2),
          onPlate(HARDWARE.reach, (side * Math.PI) / 2),
          HARDWARE.actuator,
        ),
      ),
    );
  });
  return pieces;
}

function frame(spec: BaySpec, wall: number): BufferGeometry[] {
  const { width, depth } = HARDWARE;
  const rings = spec.rings.map((radius) => {
    const top = plateAt(spec, wall, radius) + SHIELD.sink;
    return facets(
      [
        [radius, top],
        [radius, top - depth],
        [radius + width, top - depth],
        [radius + width, top],
      ],
      BELL_SEGMENTS * 2,
    );
  });
  const { count, offset, from } = spec.ribs;
  const ribs = Array.from({ length: count }, (_, index) => {
    const top = plateAt(spec, wall, from) + SHIELD.sink;
    const bounds = { inner: from, outer: wall, bottom: top - depth, top, half: width / 2 };
    return slab(bounds, offset + (index * Math.PI * 2) / count);
  });
  return [...rings, ...ribs];
}

function shield(spec: BaySpec, wall: number): BufferGeometry {
  return facets(
    [
      [0, plateAt(spec, wall, 0)],
      [wall, spec.plate],
      [wall, spec.skirt],
    ],
    BELL_SEGMENTS * 2,
  );
}

function glowMaterial(context: PartContext, part: PartId, clock: { value: number }) {
  return owned(
    context,
    part,
    new ShaderMaterial({
      uniforms: { uTime: clock },
      vertexShader: GLOW_VERTEX,
      fragmentShader: GLOW_FRAGMENT,
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    }),
  );
}

export function afterglow(time: number, off: number | null): number {
  return off === null || time < off ? 0 : smoothstep(time, off + AFTERGLOW_S, off);
}

export function offTime(burns: readonly Burn[], index: number): number | null {
  return burns.find(({ set }) => set.includes(index))?.off ?? null;
}

function bellMesh(
  context: PartContext,
  material: Material,
  bell: Bell,
  points: readonly PlanPoint[],
) {
  return placeBells(
    instancedOf(context, bellGeometry(bell), material, points.length),
    bell,
    points,
  );
}

export function* buildBay(context: PartContext, spec: BaySpec, radius: number): Steps<Bay> {
  const root = namedGroup(spec.part);
  const bellMaterial = finish(context, spec.part, BELL_FINISH);
  root.add(bellMesh(context, bellMaterial, spec.bell, spec.points));
  if (spec.extra) root.add(bellMesh(context, bellMaterial, spec.extra.bell, spec.extra.points));
  const clock = { value: 0 };
  const material = glowMaterial(context, spec.part, clock);
  const glow = instancedOf(context, glowGeometry(spec.bell), material, spec.points.length);
  placeBells(glow, spec.bell, spec.points, true);
  const heat = new Color();
  spec.points.forEach((_, index) => glow.setColorAt(index, heat));
  root.add(glow);
  yield;
  const batch = new Batch(context);
  const wall = radius - WALL_GAP;
  const metal = finish(context, spec.part, HARDWARE_FINISH);
  [...hardware(spec, wall), ...frame(spec, wall)].forEach((piece) => batch.addWith(metal, piece));
  batch.addWith(finish(context, spec.part, SHIELD_FINISH), shield(spec, wall));
  yield;
  batch.flush(root);
  const offs = spec.points.map((_, index) => offTime(spec.burns, index));
  let burning = false;
  return {
    root,
    set(throttles, time) {
      burning = false;
      clock.value = time;
      offs.forEach((off, index) => {
        const throttle = throttles[index] ?? 0;
        if (throttle > 0) burning = true;
        glow.setColorAt(index, heat.setRGB(throttle, afterglow(time, off), 0));
      });
      if (glow.instanceColor) glow.instanceColor.needsUpdate = true;
    },
    lit: () => burning,
  };
}
