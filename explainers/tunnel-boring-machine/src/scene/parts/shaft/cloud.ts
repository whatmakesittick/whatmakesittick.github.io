import {
  CanvasTexture,
  Color,
  InstancedBufferAttribute,
  PlaneGeometry,
  ShaderMaterial,
} from 'three';
import type { InstancedMesh } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { AssemblyState } from '../../../ids';
import { MOMENTS } from '../../../model/timeline';
import { THEME } from '../../../theme';
import { instancedOf, owned } from '../context';
import type { PartContext } from '../context';
import { CLOD_KIND, clodPose, heapScale } from './clods';
import type { Clod } from './clods';
import { hash } from './geometry';
import { FLOOR, HALF, LENGTH, OPENING, TOP } from './pieces';
import { CLOUD_FRAGMENT, CLOUD_VERTEX } from './cloudShader';
import { TRICKLES, TRICKLE_END } from './dust';

const ATLAS_PX = 256;
const BLOBS = 34;
const WIND = [0.38, 0.02, 0.1] as const;
const DUST_HEX = '#a39580';
const LAND_PUFFS = 7;
const CLEAR_S = [MOMENTS.groundGone + 2.5, MOMENTS.headThrough + 3.5] as const;

interface Puff {
  origin: readonly number[];
  velocity: readonly number[];
  start: number;
  life: number;
  drag: number;
  rise: number;
  size: readonly [number, number];
  opacity: number;
}

function paintAtlas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ATLAS_PX;
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  g.fillStyle = '#000';
  g.fillRect(0, 0, ATLAS_PX, ATLAS_PX);
  const cell = ATLAS_PX / 2;
  for (let c = 0; c < 4; c++) {
    const [ox, oy] = [(c % 2) * cell + cell / 2, Math.floor(c / 2) * cell + cell / 2];
    for (let i = 0; i < BLOBS; i++) {
      const k = c * 100 + i;
      const angle = hash(k + 1) * Math.PI * 2;
      const reach = cell * 0.26 * Math.sqrt(hash(k + 2));
      const x = ox + Math.cos(angle) * reach;
      const y = oy + Math.sin(angle) * reach * 0.8;
      const r = cell * (0.09 + 0.15 * hash(k + 3));
      const gradient = g.createRadialGradient(x, y, 0, x, y, r);
      gradient.addColorStop(0, `rgba(255,255,255,${0.16 + 0.16 * hash(k + 4)})`);
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gradient;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }
  return canvas;
}

function burst(puffs: Puff[], clod: Clod, heavy: number): void {
  const pose = clodPose(clod, clod.tipS + clod.landS, heapScale(0));
  const land = clod.release + clod.tipS + clod.landS;
  const count = Math.round(4 + 10 * heavy);
  for (let k = 0; k < count; k++) {
    const seed = clod.seed * 53 + k;
    const wall = k % 4 === 0;
    const angle = Math.PI * (0.05 + 0.9 * hash(seed + 1));
    const speed = (1.5 + 4 * hash(seed + 2)) * (0.5 + heavy);
    puffs.push({
      origin: [pose.x, clod.landY + 0.2, pose.z],
      velocity: wall
        ? [Math.cos(angle) * 1.5, 2.5 + 2 * hash(seed + 3), -1]
        : [Math.cos(angle) * speed, 0.6 * hash(seed + 3), Math.sin(angle) * speed],
      start: land + 0.03 * k,
      life: 6 + 4 * hash(seed + 4),
      drag: 0.7 + 0.6 * hash(seed + 5),
      rise: wall ? 0.35 + 0.2 * hash(seed + 6) : 0.06 + 0.2 * hash(seed + 6),
      size: [1.2 + heavy, 3.5 + 4 * hash(seed + 7) * (0.5 + heavy)],
      opacity: 0.4 + 0.25 * heavy,
    });
  }
}

function trail(puffs: Puff[], clod: Clod): void {
  for (let k = 0; k < 5; k++) {
    const since = clod.tipS * 0.6 + k * 0.3;
    if (since > clod.tipS + clod.landS) return;
    const pose = clodPose(clod, since, heapScale(0));
    puffs.push({
      origin: [pose.x, pose.y, pose.z],
      velocity: [0.3 * (hash(clod.seed + k) - 0.5), 0.6, 0.4],
      start: clod.release + since,
      life: 5 + 2 * hash(clod.seed * 3 + k),
      drag: 1,
      rise: 0.1,
      size: [0.8, 2.6 + clod.size[0] * 0.5],
      opacity: 0.38,
    });
  }
}

function fields(puffs: Puff[]): void {
  const spread = (
    count: number,
    seed: number,
    make: (k: number, h: (n: number) => number) => Puff,
  ): void => {
    for (let k = 0; k < count; k++) puffs.push(make(k, (n) => hash(seed + k * 13 + n)));
  };
  spread(110, 9000, (k, h) => {
    const angle = Math.PI * (0.15 + 0.7 * h(1));
    const rim = k % 3 !== 0;
    const radius = OPENING * (rim ? 0.97 : 0.45 + 0.5 * h(2));
    return {
      origin: [radius * Math.cos(angle), radius * Math.sin(angle) - (rim ? 0.3 : 0), -0.2],
      velocity: rim ? [0, -3.2, 0.5] : [(h(3) - 0.5) * 0.6, -0.4, 0.6 + 0.6 * h(4)],
      start: MOMENTS.firstDust + 0.2 + 13.8 * h(5) ** 0.8,
      life: 4 + 2 * h(6),
      drag: rim ? 0.6 : 1,
      rise: 0.02,
      size: [0.4, (rim ? 2.2 : 1.8) + 1.2 * h(7)],
      opacity: (rim ? 0.3 : 0.14) + 0.12 * (k / 110),
    };
  });
  TRICKLES.forEach(({ x, start }, i) =>
    spread(LAND_PUFFS, 9100 + i * 31, (k, h) => ({
      origin: [x, 0.2 - Math.sqrt(OPENING ** 2 - x * x), -0.25],
      velocity: [(h(1) - 0.5) * 0.8, 0.25, 0.45],
      start: start + 1.8 + ((TRICKLE_END - start - 3) * (k + h(2))) / LAND_PUFFS,
      life: 3 + h(3),
      drag: 1,
      rise: 0.12,
      size: [0.3, 1.3 + 0.5 * h(4)],
      opacity: 0.32,
    })),
  );
  spread(90, 9500, (_k, h) => ({
    origin: [(h(1) - 0.5) * 9, FLOOR + 0.8, 1.5 + 2.5 * h(2)],
    velocity: [(h(3) - 0.5) * 5, 0, 2.5 + 4 * h(4)],
    start: MOMENTS.firstFall + 1.6 + 10 * h(5),
    life: 10 + 4 * h(6),
    drag: 0.3 + 0.2 * h(7),
    rise: 0.04,
    size: [2, 4.5 + 3 * h(8)],
    opacity: 0.4,
  }));
  spread(60, 9900, (_k, h) => ({
    origin: [(h(1) - 0.5) * 17, FLOOR + 0.8 + 2 * h(2) ** 2, 0.6 + 6 * h(3)],
    velocity: [(h(4) - 0.5) * 0.6, 0, 0.4],
    start: MOMENTS.groundGone + 1 + 2.5 * h(5),
    life: 12 + 4 * h(6),
    drag: 1,
    rise: 0,
    size: [3, 5 + 2 * h(7)],
    opacity: 0.3,
  }));
  spread(40, 9300, (_k, h) => ({
    origin: [(h(1) - 0.5) * 20, FLOOR + 2 + 15 * h(2), 1 + 15 * h(3)],
    velocity: [0, 0.1, 0.2],
    start: MOMENTS.groundGone + 6 * h(4),
    life: 22 + 8 * h(5),
    drag: 1,
    rise: 0.05,
    size: [8, 12 + 4 * h(6)],
    opacity: 0.14,
  }));
  spread(80, 9700, (_k, h) => {
    const angle = Math.PI * (0.2 + 0.6 * h(1));
    return {
      origin: [OPENING * Math.cos(angle), OPENING * Math.sin(angle) - 0.4, 0.2],
      velocity: [0, -5 - 3 * h(2), 0.6],
      start: MOMENTS.firstFall + 0.5 + 12 * h(3),
      life: 4 + 2 * h(4),
      drag: 0.55,
      rise: 0,
      size: [0.6, 2.6 + 1.5 * h(5)],
      opacity: 0.3,
    };
  });
}

function puffsOf(clods: readonly Clod[]): Puff[] {
  const puffs: Puff[] = [];
  fields(puffs);
  clods.forEach((clod) => {
    if (clod.kind === CLOD_KIND.crumb) return;
    const heavy = clod.kind === CLOD_KIND.slab ? Math.min(1.2, clod.size[0] / 2) : 0.15;
    burst(puffs, clod, heavy);
    if (clod.kind === CLOD_KIND.slab) trail(puffs, clod);
  });
  return puffs;
}

export interface CloudUnit {
  mesh: InstancedMesh;
  update(state: AssemblyState): void;
}

export function buildCloud(context: PartContext, clods: readonly Clod[]): CloudUnit {
  const puffs = puffsOf(clods);
  const geometry = new PlaneGeometry(1, 1);
  const pack = (size: number, read: (puff: Puff, i: number) => readonly number[]) =>
    new InstancedBufferAttribute(new Float32Array(puffs.flatMap(read)), size);
  geometry.setAttribute(
    'aOrigin',
    pack(3, (p) => p.origin),
  );
  geometry.setAttribute(
    'aVelocity',
    pack(3, (p) => p.velocity),
  );
  geometry.setAttribute(
    'aTime',
    pack(4, (p) => [p.start, p.life, p.drag, p.rise]),
  );
  geometry.setAttribute(
    'aLook',
    pack(4, (p, i) => [p.size[0], p.size[1], p.opacity, Math.floor(hash(i + 77) * 8)]),
  );
  const atlas = context.tracker.track(new CanvasTexture(paintAtlas()));
  const uniforms = {
    uPhase: { value: 0 },
    uMap: { value: atlas },
    uWind: { value: WIND },
    uFloor: { value: FLOOR },
    uBox: { value: [HALF - 0.5, TOP, LENGTH] },
    uClear: { value: CLEAR_S },
    uColor: { value: new Color(DUST_HEX).lerp(new Color(THEME.strengthened), 0.35) },
    uSky: { value: new Color(THEME.daylight) },
    uBeam: { value: 0 },
  };
  const material = owned(
    context,
    UNDIMMED_GROUP,
    new ShaderMaterial({
      uniforms,
      vertexShader: CLOUD_VERTEX,
      fragmentShader: CLOUD_FRAGMENT,
      transparent: true,
      depthWrite: false,
      clipping: true,
    }),
  );
  const mesh = instancedOf(context, geometry, material, puffs.length);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return {
    mesh,
    update(state) {
      uniforms.uPhase.value = state.phase;
      uniforms.uBeam.value = state.run.daylight * (0.3 + 0.7 * state.run.plug.fallen);
    },
  };
}
