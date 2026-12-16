import {
  Color,
  InstancedBufferAttribute,
  Matrix4,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';
import type { InstancedMesh } from 'three';
import { lerp } from '@core/math';
import { activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import { glslFloat } from '@core/scene/shaderPatch';
import type { Point } from '../../../ids';
import { SUN, THEME, sunDirection } from '../../../theme';
import { instancedOf, owned } from '../context';
import type { PartContext } from '../context';

const STREAKS: readonly Point[] = [
  [2500, 9500, -1500],
  [1200, 8700, 800],
  [-600, 8200, -2200],
  [3500, 10200, 1800],
  [700, 7300, -1000],
  [-1500, 6800, 1200],
  [4800, 7800, -2600],
  [2000, 6200, 2400],
  [-2500, 9000, -400],
  [6500, 9000, 600],
];

const FIELD = {
  heaps: 14,
  west: -1800,
  east: 9000,
  north: -6500,
  south: 6500,
  base: [1650, 2100],
  clear: 2600,
} as const;
const HEAP = { puffs: 16, spread: 330, rise: 170, radius: [220, 420], tops: 0.45 } as const;
const STREAK = { length: [1800, 4200], width: [260, 560], wind: -0.35, veer: 0.5 } as const;
const OPACITY = { heap: 0.6, streak: [0.35, 0.6] } as const;
const SALT = { x: 1, y: 2, z: 3, size: 4, seed: 5, width: 6, turn: 7, field: 8 } as const;

const LOOK = {
  near: [0.5, 1.4],
  far: [40000, 70000],
  haze: 22000,
  hazeShare: 0.55,
  edge: [0.55, 0.95],
  lumpScale: 2.4,
  lumpEdge: 0.5,
  lumpLight: 0.5,
  flat: 0.8,
  base: [-0.85, -0.4],
  wrap: 0.38,
  top: 0.45,
  fibres: 5,
} as const;

const SCHEME_LOOK: Readonly<Record<Scheme, { lit: string; litShare: number; shade: string }>> = {
  dark: { lit: '#fff0e0', litShare: 0.45, shade: '#4f5f86' },
  light: { lit: '#ffffff', litShare: 0.15, shade: '#a5b6cb' },
};

const f = (value: number) => glslFloat(value, 4);

const VERTEX = /* glsl */ `
attribute vec4 aLook;
uniform vec3 uSun;
varying vec2 vUv;
varying vec4 vLook;
varying vec3 vSun;
varying vec3 vUp;
varying float vFar;
varying float vFade;
void main() {
  vec3 centre = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
  vec2 size = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
  vec2 corner = position.xy * size;
  vec4 view = viewMatrix * vec4(centre, 1.0);
  if (aLook.x > 0.5) {
    float c = cos(aLook.y);
    float s = sin(aLook.y);
    view = viewMatrix * vec4(centre + vec3(c * corner.x - s * corner.y, 0.0, s * corner.x + c * corner.y), 1.0);
  } else {
    view.xy += corner;
  }
  float far = length(view.xyz);
  vUv = position.xy * 2.0;
  vLook = aLook;
  vSun = normalize((viewMatrix * vec4(uSun, 0.0)).xyz);
  vUp = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  vFar = far;
  vFade = smoothstep(${f(LOOK.near[0])}, ${f(LOOK.near[1])}, distance(cameraPosition, centre) / max(size.x, size.y))
    * (1.0 - smoothstep(${f(LOOK.far[0])}, ${f(LOOK.far[1])}, far));
  gl_Position = projectionMatrix * view;
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uLit;
uniform vec3 uShade;
uniform vec3 uHaze;
varying vec2 vUv;
varying vec4 vLook;
varying vec3 vSun;
varying vec3 vUp;
varying float vFar;
varying float vFade;
float cell(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 t = fract(p);
  t = t * t * (3.0 - 2.0 * t);
  return mix(mix(cell(i), cell(i + vec2(1.0, 0.0)), t.x), mix(cell(i + vec2(0.0, 1.0)), cell(i + 1.0), t.x), t.y);
}
float lumps(vec2 p) {
  return noise(p) * 0.55 + noise(p * 2.13) * 0.3 + noise(p * 4.37) * 0.15;
}
void main() {
  float seed = vLook.z * 17.0;
  float alpha;
  float light;
  if (vLook.x > 0.5) {
    float wisp = lumps(vec2(vUv.x * 2.0, vUv.y * ${f(LOOK.fibres)}) + seed);
    alpha = (1.0 - smoothstep(${f(LOOK.edge[0])}, ${f(LOOK.edge[1])}, length(vUv))) * smoothstep(0.3, 0.75, wisp);
    light = 0.75;
  } else {
    float lump = lumps(vUv * ${f(LOOK.lumpScale)} + seed) - 0.5;
    alpha = 1.0 - smoothstep(${f(LOOK.edge[0])}, ${f(LOOK.edge[1])}, length(vUv) + lump * ${f(LOOK.lumpEdge)});
    float side = length(vUp.xy);
    float below = dot(vUv, vUp.xy / max(side, 1e-3));
    alpha *= mix(1.0, smoothstep(${f(LOOK.base[0])}, ${f(LOOK.base[1])}, below), side * ${f(LOOK.flat)});
    vec3 n = vec3(vUv, sqrt(max(1.0 - dot(vUv, vUv), 0.0)));
    light = mix(dot(n, vSun) * ${f(LOOK.wrap)} + ${f(1 - LOOK.wrap)}, dot(n, vUp) * 0.5 + 0.5, ${f(LOOK.top)}) + lump * ${f(LOOK.lumpLight)};
  }
  vec3 color = mix(uShade, uLit, clamp(light, 0.0, 1.0));
  color = mix(color, uHaze, (1.0 - exp(-vFar / ${f(LOOK.haze)})) * ${f(LOOK.hazeShare)});
  gl_FragColor = vec4(color, alpha * vLook.w * vFade);
  #include <colorspace_fragment>
}
`;

function hash(index: number, salt: number): number {
  const wave = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return wave - Math.floor(wave);
}

interface Cloud {
  readonly at: Point;
  readonly size: readonly [number, number];
  readonly look: readonly [flat: number, turn: number, seed: number, opacity: number];
}

function heapAt(index: number): Point {
  const x = lerp(FIELD.west, FIELD.east, hash(index, SALT.field));
  const z = lerp(FIELD.north, FIELD.south, hash(index, SALT.field + SALT.z));
  const out = Math.max(1, FIELD.clear / Math.hypot(x, z));
  return [x * out, lerp(FIELD.base[0], FIELD.base[1], hash(index, SALT.field + SALT.y)), z * out];
}

function heapPuffs(at: Point, heap: number): Cloud[] {
  const [x, y, z] = at;
  return Array.from({ length: HEAP.puffs }, (_, puff) => {
    const key = heap * HEAP.puffs + puff;
    const lift = hash(key, SALT.y);
    const radius =
      lerp(HEAP.radius[0], HEAP.radius[1], hash(key, SALT.size)) * (1 - HEAP.tops * lift);
    const at: Point = [
      x + (hash(key, SALT.x) - 0.5) * 2 * HEAP.spread,
      y + lift * HEAP.rise + radius / 2,
      z + (hash(key, SALT.z) - 0.5) * 2 * HEAP.spread,
    ];
    return { at, size: [radius, radius], look: [0, 0, hash(key, SALT.seed), OPACITY.heap] };
  });
}

function streak(at: Point, index: number): Cloud {
  const length = lerp(STREAK.length[0], STREAK.length[1], hash(index, SALT.size));
  const width = lerp(STREAK.width[0], STREAK.width[1], hash(index, SALT.width));
  const turn = STREAK.wind + (hash(index, SALT.turn) - 0.5) * STREAK.veer;
  const opacity = lerp(OPACITY.streak[0], OPACITY.streak[1], hash(index, SALT.seed));
  return { at, size: [length, width], look: [1, turn, hash(index, SALT.x), opacity] };
}

function material(): ShaderMaterial {
  const look = SCHEME_LOOK[activeScheme()];
  return new ShaderMaterial({
    uniforms: {
      uSun: { value: new Vector3(...sunDirection(SUN)).normalize() },
      uLit: { value: new Color(look.lit).lerp(new Color(THEME.sun), look.litShare) },
      uShade: { value: new Color(look.shade) },
      uHaze: { value: new Color(THEME.haze) },
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
}

export function skyClouds(context: PartContext): InstancedMesh {
  const heaps = Array.from({ length: FIELD.heaps }, (_, index) => heapAt(index));
  const clouds = [...heaps.flatMap(heapPuffs), ...STREAKS.map(streak)];
  const mesh = instancedOf(
    context,
    new PlaneGeometry(1, 1),
    owned(context, 'site', material()),
    clouds.length,
  );
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const looks = new Float32Array(clouds.length * 4);
  clouds.forEach(({ at, size, look }, index) => {
    mesh.setMatrixAt(
      index,
      matrix.compose(new Vector3(...at), turn, new Vector3(size[0], size[1], 1)),
    );
    looks.set(look, index * 4);
  });
  mesh.geometry.setAttribute('aLook', new InstancedBufferAttribute(looks, 4));
  mesh.computeBoundingSphere();
  mesh.name = 'clouds';
  return mesh;
}
