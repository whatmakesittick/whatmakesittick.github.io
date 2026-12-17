import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';
import type { Camera, WebGLRenderer } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { AssemblyState } from '../../../ids';
import { LUMP_SEEDS, plugAt } from '../../../model/breakthrough';
import { GRAVITY } from '../../../model/constants';
import { MOMENTS } from '../../../model/timeline';
import { PORTAL } from '../../../model/layout';
import { THEME } from '../../../theme';
import { owned } from '../context';
import type { PartContext } from '../context';
import { hash, rgb } from './geometry';
import { heapScale, heapTop } from './debris';
import { FLOOR, OPENING } from './pieces';
import type { Cell } from './plug';

const FACE_Z = -PORTAL.plugRecess + 0.05;
const KIND = { crumb: 0, dust: 1, haze: 2 } as const;
const MAX_POINT_PX = 320;

const VERTEX = `
uniform float uPhase; uniform float uScale; uniform float uDust; uniform float uFloor;
attribute vec3 aVelocity; attribute vec4 aTime; attribute vec4 aLook;
varying float vAlpha; varying float vKind; varying float vLight;
void main() {
  float age = uPhase - aTime.x;
  if (aTime.z > 0.0) age = uPhase > aTime.w ? -1.0 : mod(age, aTime.z);
  float life = aTime.y;
  float dust = step(0.5, aLook.w);
  float t = max(age, 0.0);
  float spread = mix(t, (1.0 - exp(-1.4 * t)) / 1.4, dust);
  vec3 p = position + aVelocity * spread + vec3(0.32, 0.0, 0.22) * t * dust;
  p.y -= 4.905 * aLook.z * t * t;
  p.y = max(p.y, uFloor + aLook.x * 0.35);
  float alive = step(0.0, age) * step(age, life);
  float fade = smoothstep(0.0, mix(0.02, 0.2, dust) * life, t) * (1.0 - smoothstep(0.6 * life, life, t));
  vAlpha = alive * fade * mix(1.0, 0.3, dust) * mix(1.0, uDust, step(1.5, aLook.w));
  vKind = dust;
  vLight = 0.7 + 0.25 * smoothstep(-8.5, 8.0, p.y);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float size = mix(aLook.x, aLook.y, sqrt(clamp(t / life, 0.0, 1.0)));
  gl_PointSize = alive > 0.0 ? min(size * uScale / -mv.z, ${MAX_POINT_PX.toFixed(1)}) : 0.0;
}`;

const FRAGMENT = `
uniform vec3 uDustColor; uniform vec3 uCrumbColor;
varying float vAlpha; varying float vKind; varying float vLight;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0 || vAlpha <= 0.002) discard;
  float soft = mix(1.0 - smoothstep(0.55, 1.0, d), pow(1.0 - d, 1.7), vKind);
  gl_FragColor = vec4(mix(uCrumbColor, uDustColor * vLight, vKind), vAlpha * soft);
  #include <colorspace_fragment>
}`;

class Emitter {
  readonly values: number[][] = [[], [], [], []];

  add(
    origin: readonly number[],
    velocity: readonly number[],
    time: readonly number[],
    look: readonly number[],
  ): void {
    [origin, velocity, time, look].forEach((list, i) => this.values[i].push(...list));
  }
}

function faceRain(emitter: Emitter): void {
  for (let stream = 0; stream < 12; stream++) {
    const x = (hash(stream + 10) - 0.5) * 10;
    const y = Math.sqrt(OPENING ** 2 - x * x) - 0.2 - 1.5 * hash(stream + 20);
    const start = MOMENTS.firstDust + 12 * hash(stream + 30) ** 1.5;
    const period = Math.sqrt((2 * (y - FLOOR)) / GRAVITY) + 0.3;
    for (let k = 0; k < 22; k++) {
      const jitter = (hash(stream * 40 + k) - 0.5) * 0.25;
      emitter.add(
        [x + jitter, y, FACE_Z],
        [jitter * 0.2, 0, 0.12 + 0.2 * hash(k + stream)],
        [start + (k / 22) * period, period, period, MOMENTS.groundGone + 2],
        [0.07 + 0.06 * hash(k * 3 + stream), 0.07, 1, KIND.crumb],
      );
    }
  }
  for (let puff = 0; puff < 16; puff++) {
    const angle = Math.PI * (0.15 + 0.7 * hash(puff + 50));
    const radius = OPENING * (0.45 + 0.5 * hash(puff + 60));
    const start = MOMENTS.firstDust + 0.5 + 13 * Math.sqrt(hash(puff + 70));
    for (let k = 0; k < 9; k++) {
      const spread = [
        (hash(puff * 9 + k) - 0.5) * 0.8,
        -0.2 * hash(k + puff),
        0.4 + 0.5 * hash(k * 7 + puff),
      ];
      emitter.add(
        [radius * Math.cos(angle), radius * Math.sin(angle), FACE_Z],
        spread,
        [start + 0.15 * k, 4, 0, 0],
        [0.4, 1.8, 0.03, KIND.dust],
      );
    }
  }
}

function fragments(emitter: Emitter, cells: readonly Cell[]): void {
  cells.forEach((cell) => {
    const seed = LUMP_SEEDS[cell.index];
    for (let k = 0; k < 26; k++) {
      const corner = cell.points[Math.floor(hash(cell.index * 50 + k) * cell.points.length)];
      const t = hash(cell.index * 70 + k);
      const origin = [
        cell.centre[0] + (corner[0] - cell.centre[0]) * t,
        cell.centre[1] + (corner[1] - cell.centre[1]) * t,
        FACE_Z,
      ];
      const fall = Math.sqrt((2 * Math.max(0.2, origin[1] - FLOOR)) / GRAVITY);
      const velocity = [
        (hash(k + 3) - 0.5) * 0.8,
        0.3 * (hash(k + 5) - 0.5),
        0.5 + 1.1 * hash(cell.index + k * 13),
      ];
      emitter.add(
        origin,
        velocity,
        [cell.release + 0.15 * hash(k + cell.index), fall + 1.5, 0, 0],
        [0.05 + 0.08 * hash(k * 11), 0.06, 1, KIND.crumb],
      );
    }
    for (let k = 0; k < 5; k++) {
      const velocity = [(hash(k + cell.index * 5) - 0.5) * 1.2, -0.6, 0.5 + 0.6 * hash(k)];
      emitter.add(
        [cell.centre[0], cell.centre[1], FACE_Z],
        velocity,
        [cell.release + 0.1 * k, 5, 0, 0],
        [0.6, 2.6, 0.08, KIND.dust],
      );
    }
    const fall = Math.sqrt((2 * (seed.y - FLOOR - seed.size / 2)) / GRAVITY);
    const land = seed.release + fall;
    const x = seed.x;
    const z = -PORTAL.plugRecess + 0.8 * fall;
    const y = heapTop(heapScale(plugAt(land).heap), x, z);
    for (let k = 0; k < 14; k++) {
      const angle = Math.PI * 2 * hash(cell.index * 11 + k);
      const speed = (1.5 + 2.5 * hash(k * 17 + cell.index)) * (0.5 + seed.size);
      const up = k % 3 === 0 ? 3 : 0.5;
      emitter.add(
        [x, y + 0.2, z],
        [speed * Math.cos(angle), up * hash(k), Math.abs(speed * Math.sin(angle))],
        [land + 0.04 * k, 7 + 3 * hash(k), 0, 0],
        [0.8 * seed.size + 0.4, 3.2, 0, KIND.dust],
      );
    }
  });
}

function haze(emitter: Emitter): void {
  for (let k = 0; k < 34; k++) {
    const origin = [
      (hash(k + 800) - 0.5) * 16,
      FLOOR + 0.6 + 3 * hash(k + 810) ** 2,
      1 + 12 * hash(k + 820),
    ];
    emitter.add(
      origin,
      [0, 0.2, 0.3],
      [MOMENTS.groundGone + 5 * hash(k + 830), 18, 0, 0],
      [4, 7, 0, KIND.haze],
    );
  }
}

export interface DustUnit {
  points: Points;
  shafts: Mesh;
  update(state: AssemblyState): void;
}

function lightShafts(context: PartContext): { mesh: Mesh; weights: number[]; base: number[] } {
  const positions: number[] = [];
  const base: number[] = [];
  const weights: number[] = [];
  const light = rgb(THEME.daylight, 0.22);
  const beam = (
    start: Vector3,
    end: Vector3,
    w0: number,
    w1: number,
    across: Vector3,
    group: number,
  ): void => {
    const rows = [0, 0.18, 1].map(
      (t) => [start.clone().lerp(end, t), w0 + (w1 - w0) * t, t === 0.18 ? 1 : 0] as const,
    );
    const point = (row: number, col: number): number[] => {
      const [centre, width] = rows[row];
      return centre
        .clone()
        .addScaledVector(across, (col - 1) * width)
        .toArray();
    };
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 2; col++) {
        [
          [row, col],
          [row + 1, col],
          [row + 1, col + 1],
          [row, col],
          [row + 1, col + 1],
          [row, col + 1],
        ].forEach(([r, c]) => {
          positions.push(...point(r, c));
          const factor = rows[r][2] * (c === 1 ? 1 : 0);
          base.push(light[0] * factor, light[1] * factor, light[2] * factor);
          weights.push(group);
        });
      }
    }
  };
  [-4.6, -1.6, 1.4, 4.3].forEach((x, i) => {
    const start = new Vector3(x, 4.5 + 2 * hash(i + 90), 1.2);
    const direction = new Vector3(x * 0.03, -0.6, -0.8).normalize();
    const end = start.clone().addScaledVector(direction, 15);
    const side = new Vector3().crossVectors(direction, new Vector3(1, 0, 0)).normalize();
    beam(start, end, 0.9, 2.4, new Vector3(1, 0, 0), 0);
    beam(start, end, 0.9, 2.4, side, 0);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(base.slice(), 3));
  const material = owned(
    context,
    UNDIMMED_GROUP,
    new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    }),
  );
  return { mesh: new Mesh(context.tracker.track(geometry), material), weights, base };
}

export function buildDust(context: PartContext, cells: readonly Cell[]): DustUnit {
  const emitter = new Emitter();
  faceRain(emitter);
  fragments(emitter, cells);
  haze(emitter);
  const geometry = new BufferGeometry();
  ['position', 'aVelocity', 'aTime', 'aLook'].forEach((name, i) => {
    geometry.setAttribute(name, new Float32BufferAttribute(emitter.values[i], i < 2 ? 3 : 4));
  });
  const uniforms = {
    uPhase: { value: 0 },
    uScale: { value: 400 },
    uDust: { value: 0 },
    uFloor: { value: FLOOR + 0.02 },
    uDustColor: { value: new Color(THEME.strengthened).lerp(new Color(THEME.shaftConcrete), 0.5) },
    uCrumbColor: { value: new Color(THEME.strengthened).multiplyScalar(0.7) },
  };
  const material = owned(
    context,
    UNDIMMED_GROUP,
    new ShaderMaterial({
      uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
    }),
  );
  const points = new Points(context.tracker.track(geometry), material);
  points.frustumCulled = false;
  points.onBeforeRender = (renderer: WebGLRenderer, _scene, camera: Camera) => {
    uniforms.uScale.value =
      renderer.getContext().drawingBufferHeight * 0.5 * camera.projectionMatrix.elements[5];
  };
  const shafts = lightShafts(context);
  const colors = shafts.mesh.geometry.attributes.color;
  return {
    points,
    shafts: shafts.mesh,
    update(state: AssemblyState) {
      const { plug, daylight } = state.run;
      uniforms.uPhase.value = state.phase;
      uniforms.uDust.value = plug.dust;
      const weight = [plug.fallen * daylight];
      shafts.mesh.visible = weight[0] > 0.01;
      shafts.weights.forEach((group, i) => {
        const w = weight[group];
        colors.setXYZ(
          i,
          shafts.base[i * 3] * w,
          shafts.base[i * 3 + 1] * w,
          shafts.base[i * 3 + 2] * w,
        );
      });
      colors.needsUpdate = true;
    },
  };
}
