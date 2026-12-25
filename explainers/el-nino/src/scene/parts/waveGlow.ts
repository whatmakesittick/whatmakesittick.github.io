import { AdditiveBlending, Color, Mesh, NormalBlending, Vector2 } from 'three';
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
  readonly fullM: number;
}

const TONES: Readonly<Record<WavePart, WaveTone>> = {
  kelvinWave: { deeper: '#5ff3e4', shallower: '#58a6ff', share: [1, 0], way: 1, fullM: 22 },
  rossbyWave: { deeper: '#a87bff', shallower: '#a87bff', share: [0, 1], way: -1, fullM: 5 },
};
const LEVELS = [-0.62, 0.62];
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
uniform float uFull;
uniform float uSolid;
varying float vOff;
varying float vAlong;
varying float vPush;
void main() {
  float power = clamp(abs(vPush) / uFull, 0., 1.4);
  float pulse = .78 + .22 * sin((vAlong * uWay - uTime * .9) * 5.2);
  float spread = mix(.1, .24, min(power, 1.));
  float glow = exp(-pow(vOff / spread, 2.)) * .5 + exp(-abs(vOff) / .035) * .8;
  glow *= 1. - smoothstep(.42, .62, abs(vOff));
  vec3 tone = vPush < 0. ? uShallower : uDeeper;
  float light = glow * power * pulse * uFade;
  gl_FragColor = uSolid > .5 ? vec4(dimmed(tone), min(light * 1.25, .95)) : vec4(dimmed(tone) * light * .85, 1.);
  #include <colorspace_fragment>
}
`;

export interface WaveGlow {
  readonly mesh: Mesh;
  isSeen(ocean: DrawnOcean): boolean;
}

export function buildWaveGlow(context: PartContext, part: WavePart): WaveGlow {
  const { deeper, shallower, share, way, fullM } = TONES[part];
  const isViolet = part === 'rossbyWave';
  const material = shaded(
    context,
    part,
    {
      uDeeper: { value: new Color(deeper) },
      uShallower: { value: new Color(shallower) },
      uWay: { value: way },
      uFull: { value: fullM },
      uSolid: { value: Number(isViolet) },
      uShare: { value: new Vector2(...share) },
    },
    {
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: isViolet ? NormalBlending : AdditiveBlending,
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
