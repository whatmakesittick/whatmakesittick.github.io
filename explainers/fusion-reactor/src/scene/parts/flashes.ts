import {
  CustomBlending,
  DoubleSide,
  InstancedBufferGeometry,
  Mesh,
  BufferAttribute,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
} from 'three';
import { FULL_TURN } from '@core/math';
import { PLASMA } from '../constants';

export interface FlashState {
  readonly share: number;
  readonly level: number;
  readonly drift: number;
}

export interface Flashes {
  readonly mesh: Mesh;
  set(state: FlashState): void;
  setTime(seconds: number): void;
}

export const FLASHES_NAME = 'flashes';
const FLASHES = 2200;
const STILL_AT = 0.5;
const DRAW_ORDER = 4;
const FLASH = {
  shortest: 0.4,
  longest: 0.9,
  size: 0.046,
  smallestOnScreen: 0.0045,
  halo: 0.2,
  crowding: 3.5,
  reach: 0.5,
  stretch: 1.75,
} as const;
const STREAK = { share: 0.3, length: 0.8, width: 0.003 } as const;
const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;
const QUAD = [0, 1, 2, 0, 2, 3] as const;
const LAYERS = ['glint', 'streak'] as const;

const VERTEX = /* glsl */ `
const float SHORTEST = ${FLASH.shortest.toFixed(2)}, LONGEST = ${FLASH.longest.toFixed(2)}, SIZE = ${FLASH.size.toFixed(4)}, LEAST = ${FLASH.smallestOnScreen.toFixed(4)};
const float CROWDING = ${FLASH.crowding.toFixed(2)}, SPREAD = ${FLASH.reach.toFixed(2)}, STRETCH = ${FLASH.stretch.toFixed(2)};
const float STREAKS = ${STREAK.share.toFixed(2)}, REACH = ${STREAK.length.toFixed(2)}, WIDTH = ${STREAK.width.toFixed(4)};
uniform float uShare, uTime, uDrift, uStill;
varying vec2 vAt; varying float vGlow, vStreak, vHeat;
uvec3 mixed(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec3 dice(int a, int b, int c) { return vec3(mixed(uvec3(ivec3(a, b, c))) >> 8u) / 16777216.0; }
void main() {
  vec3 own = dice(gl_InstanceID, 0, 7);
  float life = mix(SHORTEST, LONGEST, own.x);
  float clock = uTime / life + own.y * 16.0;
  int turn = int(floor(clock)) * int(1.0 - uStill);
  float age = mix(fract(clock), ${STILL_AT.toFixed(2)}, uStill);
  vec3 luck = dice(gl_InstanceID, turn, 1), spot = dice(gl_InstanceID, turn, 2), way = dice(gl_InstanceID, turn, 3);
  vStreak = position.z;
  vAt = position.xy;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  bool flies = luck.z < STREAKS && uStill < 0.5;
  if (luck.x >= uShare || (vStreak > 0.5 && !flies)) return;
  float enclosed = 1.0 - pow(1.0 - spot.x, 1.0 / CROWDING);
  float phi = spot.y * ${FULL_TURN.toFixed(5)}, theta = spot.z * ${FULL_TURN.toFixed(5)};
  float across = SPREAD * sqrt(enclosed) * (1.0 - 0.5 * uDrift);
  float r = ${PLASMA.major.toFixed(2)} + across * cos(theta);
  vec3 place = vec3(sin(phi) * r, across * STRETCH * sin(theta) + uDrift, cos(phi) * r);
  float swell = smoothstep(0.0, 0.2, age), left = 1.0 - smoothstep(0.2, 1.0, age);
  float bright = pow(luck.y, 3.0);
  vHeat = left;
  vec4 view = viewMatrix * vec4(place, 1.0);
  float near = smoothstep(0.25, 0.6, -view.z);
  float size = SIZE * mix(0.55, 1.7, bright) * mix(0.45, 1.0, swell * (0.4 + 0.6 * left));
  float least = LEAST * -view.z / projectionMatrix[1][1];
  float drawn = max(size, least);
  vGlow = swell * left * left * near * mix(0.6, 1.3, bright) * mix(1.0, size / drawn, 0.6);
  if (vStreak < 0.5) {
    view.xy += position.xy * drawn;
    gl_Position = projectionMatrix * view;
    return;
  }
  float up = way.x * 2.0 - 1.0, side = way.y * ${FULL_TURN.toFixed(5)};
  vec3 dir = vec3(sqrt(1.0 - up * up) * vec2(cos(side), sin(side)), up).xzy;
  float head = REACH * smoothstep(0.0, 1.0, age), tail = head * smoothstep(0.1, 1.0, age);
  vec4 from = viewMatrix * vec4(place + dir * tail, 1.0), to = viewMatrix * vec4(place + dir * head, 1.0);
  if (from.z > -0.2 || to.z > -0.2) return;
  vec4 end = position.x > 0.0 ? to : from;
  vec2 along = to.xy / -to.z - from.xy / -from.z;
  vec2 normal = normalize(vec2(-along.y, along.x) + 1e-6);
  end.xy += normal * position.y * max(WIDTH, 0.55 * LEAST * -end.z / projectionMatrix[1][1]);
  vGlow = left * near * 0.55 * smoothstep(0.02, 0.15, age);
  gl_Position = projectionMatrix * end;
}`;

const FRAGMENT = /* glsl */ `
uniform float uLevel;
varying vec2 vAt; varying float vGlow, vStreak, vHeat;
void main() {
  if (vStreak > 0.5) {
    float along = vAt.x * 0.5 + 0.5;
    float line = (1.0 - vAt.y * vAt.y) * along * along * (1.0 - smoothstep(0.94, 1.0, along));
    gl_FragColor = vec4(vec3(1.0, 0.93, 0.82) * line * vGlow * uLevel, 0.0);
    return;
  }
  float d = dot(vAt, vAt);
  if (d > 1.0) discard;
  float edge = (1.0 - d) * (1.0 - d);
  float core = exp(-d * 90.0), body = exp(-d * 16.0), halo = exp(-d * 4.0) * edge;
  vec3 light = vec3(1.0, 0.98, 0.94) * core * 1.6 + mix(vec3(1.0, 0.62, 0.30), vec3(1.0, 0.86, 0.62), vHeat) * body * 0.7 + vec3(1.0, 0.58, 0.30) * halo * ${FLASH.halo.toFixed(2)};
  gl_FragColor = vec4(light * vGlow * uLevel, 0.0);
}`;

function glintGeometry(): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();
  const corners = LAYERS.flatMap((_, layer) => CORNERS.flatMap(([x, y]) => [x, y, layer]));
  const index = LAYERS.flatMap((_, layer) => QUAD.map((corner) => corner + layer * CORNERS.length));
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(corners), 3));
  geometry.setIndex(index);
  geometry.instanceCount = FLASHES;
  return geometry;
}

export function buildFlashes(still: boolean): Flashes {
  const uniforms = {
    uShare: { value: 0 },
    uTime: { value: 0 },
    uDrift: { value: 0 },
    uLevel: { value: 0 },
    uStill: { value: still ? 1 : 0 },
  };
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  });
  const mesh = new Mesh(glintGeometry(), material);
  mesh.name = FLASHES_NAME;
  mesh.renderOrder = DRAW_ORDER;
  mesh.frustumCulled = false;
  return {
    mesh,
    set({ share, level, drift }) {
      uniforms.uShare.value = share;
      uniforms.uLevel.value = level;
      uniforms.uDrift.value = drift;
      mesh.visible = share * level > 0;
    },
    setTime(seconds) {
      uniforms.uTime.value = seconds;
    },
  };
}
