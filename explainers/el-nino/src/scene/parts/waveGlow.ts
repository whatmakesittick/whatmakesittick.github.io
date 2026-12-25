import { AdditiveBlending, Color, Mesh, Vector2 } from 'three';
import { LAYERS } from '../constants';
import { largestOf } from '../drawnOcean';
import type { DrawnOcean } from '../drawnOcean';
import { FRONT_LINES } from '../geometry/faceLines';
import { shaded } from './context';
import type { PartContext } from './context';
import { OCEAN_GLSL } from './fields';
import { stripAlong } from './waterFaces';

type WavePart = 'kelvinWave' | 'rossbyWave';

interface WaveTone {
  readonly deeper: string;
  readonly shallower: string;
  readonly share: readonly [kelvin: number, rossby: number];
  readonly way: 1 | -1;
}

const TONES: Readonly<Record<WavePart, WaveTone>> = {
  kelvinWave: { deeper: '#5ff3e4', shallower: '#58a6ff', share: [1, 0], way: 1 },
  rossbyWave: { deeper: '#b594ff', shallower: '#b594ff', share: [0, 1], way: -1 },
};
const LEVELS = [-0.62, 0.62];
const FULL_GLOW_M = 22;
const LEAST_SEEN_M = 0.6;

const VERTEX = /* glsl */ `
${OCEAN_GLSL}
uniform vec2 uShare;
varying float vOff;
varying float vAlong;
varying float vPush;
void main() {
  vec4 water = waterAt(position.x);
  float border = layerY(depthAt(water, position.z), levelAt(water, position.z));
  vOff = position.y;
  vAlong = position.x + max(position.z, 0.);
  vPush = dot(water.gb, uShare);
  vec3 at = position + normal * .006;
  at.y = border + position.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.);
}
`;

const FRAGMENT = /* glsl */ `
${OCEAN_GLSL}
uniform vec3 uDeeper;
uniform vec3 uShallower;
uniform float uWay;
varying float vOff;
varying float vAlong;
varying float vPush;
void main() {
  float power = clamp(abs(vPush) / ${FULL_GLOW_M.toFixed(1)}, 0., 1.4);
  float pulse = .78 + .22 * sin((vAlong * uWay - uTime * .9) * 5.2);
  float spread = mix(.1, .24, min(power, 1.));
  float glow = exp(-pow(vOff / spread, 2.)) * .5 + exp(-abs(vOff) / .035) * .8;
  glow *= 1. - smoothstep(.42, .62, abs(vOff));
  vec3 colour = (vPush < 0. ? uShallower : uDeeper) * glow * power * pulse * uFade;
  gl_FragColor = vec4(dimmed(colour) * .85, 1.);
  #include <colorspace_fragment>
}
`;

export interface WaveGlow {
  readonly mesh: Mesh;
  isSeen(ocean: DrawnOcean): boolean;
}

export function buildWaveGlow(context: PartContext, part: WavePart): WaveGlow {
  const { deeper, shallower, share, way } = TONES[part];
  const material = shaded(
    context,
    part,
    {
      uDeeper: { value: new Color(deeper) },
      uShallower: { value: new Color(shallower) },
      uWay: { value: way },
      uShare: { value: new Vector2(...share) },
    },
    {
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    },
  );
  const mesh = new Mesh(context.tracker.track(stripAlong(FRONT_LINES, LEVELS)), material);
  mesh.name = part;
  mesh.frustumCulled = false;
  mesh.renderOrder = LAYERS.waves;
  return {
    mesh,
    isSeen: ({ kelvinM, rossbyM }) =>
      largestOf(part === 'kelvinWave' ? kelvinM : rossbyM) > LEAST_SEEN_M,
  };
}
