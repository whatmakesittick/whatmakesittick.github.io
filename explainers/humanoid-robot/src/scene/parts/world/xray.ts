import { MathUtils, Vector3 } from 'three';
import type { BufferGeometry, Camera, Intersection, Material, Mesh } from 'three';
import { hitMaterial, isMesh } from '@core/scene/occlusion';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import type { Point } from '../../../ids';
import { filled } from './shapes';

export const ZONE = { right: 0, left: 1, crossbar: 2, none: -1 } as const;
export type Zone = (typeof ZONE)[keyof typeof ZONE];
export type Segment = readonly [from: Point, to: Point];
export interface Reach {
  readonly axes: readonly Segment[];
  readonly blocks: boolean;
}

export interface Xray {
  patch<M extends Material>(material: M): M;
  setDistance(distance: number): void;
  follow(camera: Camera): void;
}

const ATTRIBUTE = 'fixtureZone';
const NEAR = [0.45, 0.75] as const;
const CLOSE = [5.4, 5.9] as const;
const FRAMED = [0.75, 1.05] as const;
const SNAP = [0.2, 0.8] as const;
const AHEAD_CLEAR = 0.25;
const AHEAD_EDGE = 0.05;
const SAMPLES = 9;
const HIDDEN = 0.5;
const OUTSIDE = [0.06, 0.14] as const;
const OUTSIDE_REACH = [1.3, 1.7] as const;
const DITHER =
  'float worldDither(vec2 pixel) {\n  return fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715))));\n}';
const VERTEX_HEAD = `attribute float ${ATTRIBUTE};\nuniform vec3 uFixtureFade;\nvarying float vFixtureFade;`;
const VERTEX_BODY = `vFixtureFade = dot(uFixtureFade, vec3(equal(vec3(${ATTRIBUTE}), vec3(0.0, 1.0, 2.0))));`;

export function inject(source: string, anchor: string, addition: string): string {
  const include = `#include <${anchor}>`;
  return source.replace(include, `${include}\n${addition}`);
}

export function dissolve(fragment: string, head: string, share: string): string {
  return inject(
    inject(fragment, 'common', `${head}${DITHER}`),
    'clipping_planes_fragment',
    `if (worldDither(gl_FragCoord.xy) < ${share}) discard;`,
  );
}

export function tagZone(geometry: BufferGeometry, zone: Zone): BufferGeometry {
  return filled(geometry, ATTRIBUTE, [zone]);
}

const fades = new WeakMap<Material, Vector3>();

export function keepsFixtureHit(hit: Intersection): boolean {
  const material = hitMaterial(hit);
  const fade = material && fades.get(material);
  if (!fade || !hit.face || !isMesh(hit.object)) return true;
  const zone = hit.object.geometry.getAttribute(ATTRIBUTE)?.getX(hit.face.a) ?? ZONE.none;
  return zone < 0 || fade.getComponent(zone) < HIDDEN;
}

const eye = new Vector3();
const forward = new Vector3();
const from = new Vector3();
const along = new Vector3();
const sample = new Vector3();
const screen = new Vector3();
const point = new Vector3();

function fadeAt(at: Vector3, camera: Camera, distance: number): number {
  const depth = sample.subVectors(at, eye).dot(forward);
  if (depth <= 0) return 0;
  screen.copy(at).project(camera);
  const edge = Math.max(Math.abs(screen.x), Math.abs(screen.y));
  const framed = 1 - MathUtils.smoothstep(edge, ...FRAMED);
  return framed * (1 - MathUtils.smoothstep(depth, distance - AHEAD_CLEAR, distance - AHEAD_EDGE));
}

function segmentFade([a, b]: Segment, camera: Camera, distance: number): number {
  from.set(...a);
  along.set(...b).sub(from);
  const length = along.lengthSq();
  const share =
    length > 0 ? MathUtils.clamp(sample.subVectors(eye, from).dot(along) / length, 0, 1) : 0;
  const nearest = point.copy(from).addScaledVector(along, share);
  const near = 1 - MathUtils.smoothstep(nearest.distanceTo(eye), ...NEAR);
  const close = 1 - MathUtils.smoothstep(distance, ...CLOSE);
  if (close <= 0) return near;
  let hidden = fadeAt(nearest, camera, distance);
  for (let i = 0; i < SAMPLES; i += 1) {
    point.copy(from).addScaledVector(along, i / (SAMPLES - 1));
    hidden = Math.max(hidden, fadeAt(point, camera, distance));
  }
  return Math.max(near, hidden * close);
}

export function createXray(reach: readonly Reach[]): Xray {
  const fade = { value: new Vector3() };
  let distance = Number.POSITIVE_INFINITY;
  return {
    patch: (material) => {
      fades.set(material, fade.value);
      return chainShaderPatch(material, 'fixture-xray', (shader) => {
        shader.uniforms.uFixtureFade = fade;
        shader.vertexShader = inject(
          inject(shader.vertexShader, 'common', VERTEX_HEAD),
          'begin_vertex',
          VERTEX_BODY,
        );
        shader.fragmentShader = dissolve(
          shader.fragmentShader,
          'varying float vFixtureFade;\n',
          'vFixtureFade',
        );
      });
    },
    setDistance: (value) => {
      distance = value;
    },
    follow: (camera) => {
      eye.setFromMatrixPosition(camera.matrixWorld);
      camera.getWorldDirection(forward);
      reach.forEach(({ axes, blocks }, zone) => {
        const amount = axes.reduce(
          (most, segment) =>
            Math.max(most, segmentFade(segment, camera, blocks ? distance : Infinity)),
          0,
        );
        fade.value.setComponent(zone, MathUtils.smoothstep(amount, ...SNAP));
      });
    },
  };
}

export function openFromOutside(mesh: Mesh<BufferGeometry, Material>): Mesh {
  const fade = new Vector3();
  fades.set(mesh.material, fade);
  tagZone(mesh.geometry, ZONE.right);
  chainShaderPatch(mesh.material, 'cheek-xray', (shader) => {
    shader.uniforms.uCheekFade = { value: fade };
    shader.fragmentShader = dissolve(
      shader.fragmentShader,
      'uniform vec3 uCheekFade;\n',
      'uCheekFade.x',
    );
  });
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    const local = mesh.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
    fade.x =
      MathUtils.smoothstep(-local.x, ...OUTSIDE) *
      (1 - MathUtils.smoothstep(local.length(), ...OUTSIDE_REACH));
  };
  return mesh;
}
