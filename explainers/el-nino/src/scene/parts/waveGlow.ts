import { Color, CustomBlending, Mesh, OneFactor, OneMinusSrcAlphaFactor, Vector2 } from 'three';
import { LAYERS, WAVE_TONES } from '../constants';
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
  readonly cover: number;
  readonly share: readonly [kelvin: number, rossby: number];
  readonly way: 1 | -1;
  readonly fullM: number;
}

const TONES: Readonly<Record<WavePart, WaveTone>> = {
  kelvinWave: {
    deeper: WAVE_TONES.kelvin,
    shallower: '#58a6ff',
    cover: 0.7,
    share: [1, 0],
    way: 1,
    fullM: 20,
  },
  rossbyWave: {
    deeper: WAVE_TONES.rossby,
    shallower: WAVE_TONES.rossby,
    cover: 1,
    share: [0, 1],
    way: -1,
    fullM: 4.6,
  },
};
const LEVELS = [-0.85, 0.85];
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
uniform float uCover;
varying float vOff;
varying float vAlong;
varying float vPush;
void main() {
  float power = pow(clamp(abs(vPush) / uFull, 0., 1.3), .75);
  float run = vAlong * uWay * .85 - uTime * .75;
  float bead = pow(.5 + .5 * cos(run * 6.2831853), 2.);
  float spread = mix(.16, .3, min(power, 1.));
  float bloom = exp(-pow(vOff / spread, 2.)) * mix(.5, .66, bead);
  float veil = exp(-abs(vOff) / .3) * .16;
  float core = exp(-pow(vOff / .06, 2.));
  float shut = 1. - smoothstep(.55, .85, abs(vOff));
  float light = min((bloom + veil + core * mix(.2, .45, bead)) * power, 1.) * shut * uFade;
  vec3 tone = vPush < 0. ? uShallower : uDeeper;
  vec3 colour = mix(tone, vec3(1.), core * mix(.1, .5, bead));
  gl_FragColor = vec4(dimmed(colour) * light, light * uCover);
  #include <colorspace_fragment>
}
`;

export interface WaveGlow {
  readonly mesh: Mesh;
  isSeen(ocean: DrawnOcean): boolean;
}

export function buildWaveGlow(context: PartContext, part: WavePart): WaveGlow {
  const { deeper, shallower, cover, share, way, fullM } = TONES[part];
  const material = shaded(
    context,
    part,
    {
      uDeeper: { value: new Color(deeper) },
      uShallower: { value: new Color(shallower) },
      uWay: { value: way },
      uFull: { value: fullM },
      uCover: { value: cover },
      uShare: { value: new Vector2(...share) },
    },
    {
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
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
