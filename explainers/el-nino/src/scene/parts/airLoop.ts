import { Color, Mesh, PlaneGeometry, Vector4 } from 'three';
import { altitudeToY, lonToX } from '../../model/scale';
import { smoothstep } from '@core/math';
import { AIR } from '../../theme';
import { LAYERS } from '../constants';
import type { DrawnOcean } from '../drawnOcean';
import { instancesOf } from '../geometry/attributes';
import { SEE_THROUGH, shaded } from './context';
import type { PartContext } from './context';
import { ARROW_GLSL, OCEAN_GLSL, SCREEN_GLSL } from './fields';

const LOOPS = 2;
const STEPS = 240;
const LOOP = {
  sinkE: 262,
  islandsE: 124,
  highKm: 14.6,
  lowKm: 2.7,
  z: -0.9,
  leastSpan: 1.2,
} as const;

export const LOOP_TOP_Y = altitudeToY(LOOP.highKm);
export const LOOP_Z = LOOP.z;

const VERTEX = /* glsl */ `
${OCEAN_GLSL}
${SCREEN_GLSL}
uniform vec4 uLoops[${LOOPS}];
uniform float uShown[${LOOPS}];
attribute float aLoop;
varying vec2 vUv;
varying vec2 vLook;
const float bend = .85;
const float quarter = 1.5707963;

vec4 pathAt(float share, vec2 size, out float whole) {
  float r = min(bend, min(size.x, size.y) * .45);
  vec2 straight = size - 2. * r;
  float arc = r * quarter;
  whole = 2. * (straight.x + straight.y) + 4. * arc;
  float d = share * whole;
  if (d < straight.y) return vec4(0., r + d, 0., 1.);
  d -= straight.y;
  if (d < arc) { float a = d / r; return vec4(r - r * cos(a), size.y - r + r * sin(a), sin(a), cos(a)); }
  d -= arc;
  if (d < straight.x) return vec4(r + d, size.y, 1., 0.);
  d -= straight.x;
  if (d < arc) { float a = d / r; return vec4(size.x - r + r * sin(a), size.y - r + r * cos(a), cos(a), -sin(a)); }
  d -= arc;
  if (d < straight.y) return vec4(size.x, size.y - r - d, 0., -1.);
  d -= straight.y;
  if (d < arc) { float a = d / r; return vec4(size.x - r + r * cos(a), r - r * sin(a), -sin(a), -cos(a)); }
  d -= arc;
  if (d < straight.x) return vec4(size.x - r - d, 0., -1., 0.);
  d -= straight.x;
  float a = d / r;
  return vec4(r - r * sin(a), r - r * cos(a), -cos(a), sin(a));
}

void main() {
  int loop = int(aLoop + .5);
  vec4 plan = uLoops[loop];
  vec2 size = vec2(abs(plan.y - plan.x), plan.w - plan.z);
  float way = sign(plan.y - plan.x);
  float whole;
  vec4 path = pathAt(position.x + .5, size, whole);
  vec3 at = vec3(plan.x + path.x * way, plan.z + path.y, ${LOOP.z.toFixed(2)});
  vec2 along = vec2(path.z * way, path.w);
  vec4 world = modelMatrix * vec4(at, 1.);
  float wide = max(.085, pixelAt(world.xyz) * 2.6);
  world.xyz += vec3(-along.y, along.x, 0.) * position.y * 2. * wide * vec3(1., uRelief, 1.);
  vUv = vec2((position.x + .5) * whole, position.y * 2.);
  vLook = vec2(uShown[loop], whole);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
${OCEAN_GLSL}
${ARROW_GLSL}
uniform vec3 uColour;
varying vec2 vUv;
varying vec2 vLook;
void main() {
  float count = max(floor(vLook.y / .78), 1.);
  float dash = fract((vUv.x / vLook.y) * count - uTime * .62);
  float arrow = arrowAt(vec2(clamp(dash / .82, 0., 1.), vUv.y), .66) * step(dash, .82);
  float halo = exp(-vUv.y * vUv.y * 2.2) * .12;
  float alpha = (arrow * mix(.12, .92, smoothstep(0., .7, dash)) + halo) * vLook.x * uFade;
  if (alpha < .004) discard;
  gl_FragColor = vec4(dimmed(uColour), alpha);
  #include <colorspace_fragment>
}
`;

export interface AirLoop {
  readonly mesh: Mesh;
  set(ocean: DrawnOcean): void;
}

export function buildAirLoop(context: PartContext): AirLoop {
  const geometry = instancesOf(new PlaneGeometry(1, 1, STEPS, 1), LOOPS, { aLoop: [[0, 1], 1] });
  const loops = [new Vector4(), new Vector4()];
  const shown = new Float32Array(LOOPS);
  const material = shaded(
    context,
    'airLoop',
    {
      uLoops: { value: loops },
      uShown: { value: shown },
      uColour: { value: new Color(AIR.trade) },
    },
    { vertexShader: VERTEX, fragmentShader: FRAGMENT, ...SEE_THROUGH },
  );
  const mesh = new Mesh(context.tracker.track(geometry), material);
  mesh.name = 'airLoop';
  mesh.frustumCulled = false;
  mesh.renderOrder = LAYERS.loop;
  return {
    mesh,
    set({ stormsE, stormsShift }) {
      const rises = lonToX(stormsE);
      const low = altitudeToY(LOOP.lowKm);
      const east = lonToX(LOOP.sinkE);
      const west = Math.min(lonToX(LOOP.islandsE), rises - LOOP.leastSpan);
      loops[0].set(rises + 0.12, east, low, LOOP_TOP_Y);
      loops[1].set(rises - 0.12, west, low, LOOP_TOP_Y);
      shown[0] = 1;
      shown[1] = smoothstep(stormsShift, 0.12, 0.7);
    },
  };
}
