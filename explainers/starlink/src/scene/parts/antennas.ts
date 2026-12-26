import {
  AdditiveBlending,
  CircleGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
} from 'three';
import type { IUniform } from 'three';
import { DISH } from '../../model/layout';
import { WAVES } from '../../theme';
import { GLOWING, shaded } from './context';
import type { PartContext } from './context';
import { f, toneOf } from './glsl';

export const DRAWN_SPACING = DISH.length / 16;

const SEGMENTS = 8;
const FILL = 0.36;
const MARGIN = { length: 0.965, width: 0.95 } as const;

const VERTEX = /* glsl */ `
attribute vec2 aSpot;
varying vec2 vAt;
varying float vWave;
varying float vUsed;
uniform float uLean;
uniform float uBeat;
uniform float uSources;
void main() {
  vAt = position.xy;
  vec3 spot = vec3(aSpot.x, 0., aSpot.y) + vec3(position.x, 0., -position.y);
  float column = aSpot.x / ${f(DRAWN_SPACING)};
  vWave = .5 + .5 * cos(3.14159265 * column * uLean - uBeat);
  vUsed = 1. - smoothstep(uSources * .5 - .02, uSources * .5 + .06, abs(column));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(spot, 1.);
}
`;

const FRAGMENT = /* glsl */ `
varying vec2 vAt;
varying float vWave;
varying float vUsed;
uniform float uPresence;
uniform float uPower;
void main() {
  float peak = pow(vWave, 2.2);
  vec3 copper = vec3(.11, .066, .030);
  vec3 tone = mix(${toneOf(WAVES.weak)}, ${toneOf(WAVES.strong)}, peak);
  vec3 light = tone * (.05 + 1.5 * peak) * vUsed * uPower;
  gl_FragColor = vec4((copper + light) * uPresence, 1.);
  #include <colorspace_fragment>
}
`;

const SPILL_VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;

const SPILL_FRAGMENT = /* glsl */ `
uniform float uLean;
uniform float uBeat;
uniform float uSources;
uniform float uPresence;
uniform float uPower;
varying vec2 vAt;
void main() {
  float column = vAt.x / ${f(DRAWN_SPACING)};
  float wave = pow(.5 + .5 * cos(3.14159265 * column * uLean - uBeat), 2.);
  float used = 1. - smoothstep(uSources * .5 - .5, uSources * .5 + .6, abs(column));
  gl_FragColor = vec4(${toneOf(WAVES.weak)} * (.05 + .5 * wave) * used * uPower * uPresence, 1.);
  #include <colorspace_fragment>
}
`;

export interface WaveUniforms {
  readonly uLean: IUniform<number>;
  readonly uBeat: IUniform<number>;
  readonly uSources: IUniform<number>;
  readonly uPower: IUniform<number>;
}

export function buildSpill(
  context: PartContext,
  waves: WaveUniforms,
  presence: IUniform<number>,
): Mesh {
  const { length, width } = DISH;
  const geometry = new PlaneGeometry(length * MARGIN.length, width * MARGIN.width);
  geometry.rotateX(-Math.PI / 2);
  const material = shaded(
    context,
    'antennas',
    { ...waves, uPresence: presence },
    { vertexShader: SPILL_VERTEX, fragmentShader: SPILL_FRAGMENT, ...GLOWING },
  );
  const mesh = new Mesh(context.tracker.track(geometry), material);
  mesh.raycast = () => undefined;
  return mesh;
}

export function buildAntennas(
  context: PartContext,
  waves: WaveUniforms,
  presence: IUniform<number>,
): Mesh {
  const { columns, rows, length, width } = DISH;
  const [stepX, stepZ] = [(length * MARGIN.length) / columns, (width * MARGIN.width) / rows];
  const disc = new CircleGeometry(stepX * FILL, SEGMENTS);
  const geometry = context.tracker.track(new InstancedBufferGeometry());
  geometry.index = disc.index;
  geometry.setAttribute('position', disc.getAttribute('position'));
  const spots = Array.from({ length: columns * rows }, (_, index) => [
    ((index % columns) - (columns - 1) / 2) * stepX,
    (Math.floor(index / columns) - (rows - 1) / 2) * stepZ,
  ]);
  geometry.setAttribute('aSpot', new InstancedBufferAttribute(new Float32Array(spots.flat()), 2));
  geometry.instanceCount = spots.length;
  const material = shaded(
    context,
    'antennas',
    { ...waves, uPresence: presence },
    {
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    },
  );
  const mesh = new Mesh(geometry, material);
  mesh.name = 'antennas';
  mesh.frustumCulled = false;
  mesh.raycast = () => undefined;
  return mesh;
}
