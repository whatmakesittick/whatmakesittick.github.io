import { BufferGeometry, Color, Float32BufferAttribute, Points, ShaderMaterial } from 'three';
import type { Camera, WebGLRenderer } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { AssemblyState } from '../../../ids';
import { GRAVITY } from '../../../model/constants';
import { MOMENTS } from '../../../model/timeline';
import { PORTAL } from '../../../model/layout';
import { owned } from '../context';
import type { PartContext } from '../context';
import { CLOD_KIND, clodPose, heapScale } from './clods';
import type { Clod } from './clods';
import { wetColour } from './debris';
import { hash } from './geometry';
import { FLOOR, OPENING } from './pieces';
import type { Cell } from './plug';

const FACE_Z = -PORTAL.plugRecess + 0.05;
const POUR_STREAMS = 16;
const POUR_PER_STREAM = 34;
const TRAIL_CRUMBS = 12;
const MAX_POINT_PX = 64;

const VERTEX = `
#include <common>
#include <clipping_planes_pars_vertex>
uniform float uPhase; uniform float uScale; uniform float uFloor;
attribute vec3 aVelocity; attribute vec4 aTime; attribute vec4 aLook;
varying float vAlpha; varying float vLight;
void main() {
  float age = uPhase - aTime.x;
  if (aTime.z > 0.0) age = uPhase > aTime.w || age < 0.0 ? -1.0 : mod(age, aTime.z);
  float t = max(age, 0.0);
  vec3 p = position + aVelocity * t;
  p.y -= 4.905 * aLook.z * t * t;
  p.y = max(p.y, uFloor + aLook.x * 0.35);
  float alive = step(0.0, age) * step(age, aTime.y);
  vAlpha = alive * (1.0 - smoothstep(0.75 * aTime.y, aTime.y, t));
  vLight = 0.75 + 0.35 * smoothstep(-8.5, 8.0, p.y) + 0.25 * aLook.w;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = alive > 0.0 ? min(aLook.x * uScale / -mvPosition.z, ${MAX_POINT_PX.toFixed(1)}) : 0.0;
  #include <clipping_planes_vertex>
}`;

const FRAGMENT = `
#include <common>
#include <clipping_planes_pars_fragment>
uniform vec3 uCrumbColor;
varying float vAlpha; varying float vLight;
void main() {
  #include <clipping_planes_fragment>
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  if (d > 1.0 || vAlpha <= 0.002) discard;
  float shade = 1.0 - 0.35 * smoothstep(-0.4, 0.5, c.y);
  gl_FragColor = vec4(uCrumbColor * vLight * shade, vAlpha * (1.0 - smoothstep(0.7, 1.0, d)));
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
  for (let stream = 0; stream < 14; stream++) {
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
        [0.1 + 0.1 * hash(k * 3 + stream), 0, 1, 0.2],
      );
    }
  }
}

function pour(emitter: Emitter): void {
  for (let stream = 0; stream < POUR_STREAMS; stream++) {
    const angle = Math.PI * (0.18 + (0.64 * (stream + hash(stream + 400))) / POUR_STREAMS);
    const x = OPENING * Math.cos(angle);
    const y = OPENING * Math.sin(angle) - 0.25;
    const start = MOMENTS.firstFall + 0.3 + 4 * hash(stream + 410);
    const end = MOMENTS.headThrough + 1.5 + 3 * hash(stream + 420);
    const period = Math.sqrt((2 * (y - FLOOR)) / GRAVITY);
    for (let k = 0; k < POUR_PER_STREAM; k++) {
      const jitter = (hash(stream * 60 + k) - 0.5) * 0.9;
      emitter.add(
        [x + jitter, y, FACE_Z + 0.2 * hash(k + stream * 3)],
        [jitter * 0.3, -0.5 * hash(k * 5 + stream), 0.3 + 0.5 * hash(k + stream)],
        [start + (k / POUR_PER_STREAM) * period, period, period, end],
        [0.06 + 0.12 * hash(k * 3 + stream) ** 2, 0, 1, 0.1],
      );
    }
  }
}

function crumbs(emitter: Emitter, cells: readonly Cell[], clods: readonly Clod[]): void {
  cells.forEach((cell) => {
    for (let k = 0; k < 26; k++) {
      const corner = cell.points[Math.floor(hash(cell.index * 50 + k) * cell.points.length)];
      const t = hash(cell.index * 70 + k);
      const origin = [
        cell.centre[0] + (corner[0] - cell.centre[0]) * t,
        cell.centre[1] + (corner[1] - cell.centre[1]) * t,
        FACE_Z,
      ];
      const fall = Math.sqrt((2 * Math.max(0.2, origin[1] - FLOOR)) / GRAVITY);
      emitter.add(
        origin,
        [
          (hash(k + 3) - 0.5) * 0.8,
          0.3 * (hash(k + 5) - 0.5),
          0.5 + 1.1 * hash(cell.index + k * 13),
        ],
        [cell.release + 0.3 * hash(k + cell.index), fall + 1.5, 0, 0],
        [0.05 + 0.1 * hash(k * 11), 0, 1, 0],
      );
    }
  });
  clods.forEach((clod) => {
    if (clod.kind !== CLOD_KIND.slab) return;
    for (let k = 0; k < TRAIL_CRUMBS; k++) {
      const since = clod.tipS + (k / TRAIL_CRUMBS) * clod.landS * 0.8;
      const a = clodPose(clod, since, heapScale(0));
      const b = clodPose(clod, since + 0.05, heapScale(0));
      const fall = Math.sqrt((2 * Math.max(0.2, a.y - FLOOR)) / GRAVITY);
      emitter.add(
        [a.x + (hash(k + clod.seed) - 0.5) * clod.size[0] * 0.6, a.y, a.z],
        [(b.x - a.x) * 20 + (hash(k * 3) - 0.5), (b.y - a.y) * 20 + 2, (b.z - a.z) * 20],
        [clod.release + since, fall + 1, 0, 0],
        [0.06 + 0.12 * hash(k * 7 + clod.seed), 0, 1, 0.15],
      );
    }
  });
}

export interface DustUnit {
  points: Points;
  update(state: AssemblyState): void;
}

export function buildDust(
  context: PartContext,
  cells: readonly Cell[],
  clods: readonly Clod[],
): DustUnit {
  const emitter = new Emitter();
  faceRain(emitter);
  pour(emitter);
  crumbs(emitter, cells, clods);
  const geometry = new BufferGeometry();
  ['position', 'aVelocity', 'aTime', 'aLook'].forEach((name, i) => {
    geometry.setAttribute(name, new Float32BufferAttribute(emitter.values[i], i < 2 ? 3 : 4));
  });
  const uniforms = {
    uPhase: { value: 0 },
    uScale: { value: 400 },
    uFloor: { value: FLOOR + 0.02 },
    uCrumbColor: { value: new Color(...wetColour(1.05)) },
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
      clipping: true,
    }),
  );
  const points = new Points(context.tracker.track(geometry), material);
  points.frustumCulled = false;
  points.onBeforeRender = (renderer: WebGLRenderer, _scene, camera: Camera) => {
    uniforms.uScale.value =
      renderer.getContext().drawingBufferHeight * 0.5 * camera.projectionMatrix.elements[5];
  };
  return {
    points,
    update(state: AssemblyState) {
      uniforms.uPhase.value = state.phase;
    },
  };
}
