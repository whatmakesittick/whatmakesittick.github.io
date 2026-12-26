import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Mesh,
  PlaneGeometry,
  Points,
  Vector3,
} from 'three';
import type { IUniform } from 'three';
import { FULL_TURN } from '@core/math';
import { seededRandom } from '@core/random';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { LAYERS } from '../constants';
import { shaded } from './context';
import type { PartContext } from './context';
import { EARTH_GLSL } from './glsl';

const COUNT = 1200;
const SEED = 2019;
const BRIGHT_ONES = 5;
const TONES = [
  [0.72, 0.82, 1],
  [1, 1, 1],
  [1, 0.9, 0.76],
] as const;
const AXES = 3;

const STARS_VERTEX = /* glsl */ `
attribute float aSize;
attribute vec3 aTone;
uniform float uDensity;
uniform float uPresence;
varying vec3 vLight;
void main() {
  gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
  gl_PointSize = (1.5 + 1.7 * aSize) * uDensity;
  vLight = aTone * (.2 + .8 * aSize) * uPresence;
}
`;

const STARS_FRAGMENT = /* glsl */ `
varying vec3 vLight;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  gl_FragColor = vec4(vLight * smoothstep(1., .1, r), 1.);
}
`;

const GLOW_VERTEX = /* glsl */ `
${EARTH_GLSL}
varying vec2 vAt;
void main() {
  vAt = position.xy * 2.;
  vec3 side = normalize(cross(SUN, vec3(0., 1., 0.)));
  vec3 top = cross(side, SUN);
  vec3 spot = SUN + (side * position.x + top * position.y) * 2.4;
  gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * spot, 1.)).xyww;
}
`;

const GLOW_FRAGMENT = /* glsl */ `
uniform float uPresence;
varying vec2 vAt;
void main() {
  float r = length(vAt);
  float edge = smoothstep(1., .4, r);
  float disc = smoothstep(.012, .008, r) + .55 * exp(-r * 34.) + .22 * exp(-r * 9.) + .1 * exp(-r * 3.2);
  vec3 tone = mix(vec3(1., .62, .34), vec3(1., .95, .86), exp(-r * 26.));
  gl_FragColor = vec4(tone * disc * edge * uPresence, 1.);
}
`;

const INFINITE = { transparent: true, depthWrite: false, blending: AdditiveBlending } as const;

export function buildStars(context: PartContext, presence: IUniform<number>): Points {
  const random = seededRandom(SEED);
  const geometry = context.tracker.track(new BufferGeometry());
  const stars = Array.from({ length: COUNT }, () => {
    const height = random() * 2 - 1;
    const turn = random() * FULL_TURN;
    const across = Math.sqrt(1 - height * height);
    return {
      at: new Vector3(Math.cos(turn) * across, height, Math.sin(turn) * across),
      size: random() ** BRIGHT_ONES,
      tone: TONES[Math.floor(random() * TONES.length)],
    };
  });
  const attribute = (values: number[], size: number) =>
    new BufferAttribute(new Float32Array(values), size);
  geometry.setAttribute(
    'position',
    attribute(
      stars.flatMap(({ at }) => at.toArray()),
      AXES,
    ),
  );
  geometry.setAttribute(
    'aTone',
    attribute(
      stars.flatMap(({ tone }) => [...tone]),
      AXES,
    ),
  );
  geometry.setAttribute(
    'aSize',
    attribute(
      stars.map(({ size }) => size),
      1,
    ),
  );
  const material = shaded(
    context,
    UNDIMMED_GROUP,
    { uPresence: presence },
    { vertexShader: STARS_VERTEX, fragmentShader: STARS_FRAGMENT, ...INFINITE },
  );
  const points = new Points(geometry, material);
  points.name = 'stars';
  points.renderOrder = LAYERS.stars;
  points.frustumCulled = false;
  points.onBeforeRender = context.screen.measure;
  return points;
}

export function buildSunGlow(context: PartContext, presence: IUniform<number>): Mesh {
  const material = shaded(
    context,
    UNDIMMED_GROUP,
    { uPresence: presence },
    { vertexShader: GLOW_VERTEX, fragmentShader: GLOW_FRAGMENT, ...INFINITE },
  );
  const mesh = new Mesh(context.tracker.track(new PlaneGeometry(1, 1)), material);
  mesh.name = 'sunGlow';
  mesh.renderOrder = LAYERS.sunGlow;
  mesh.frustumCulled = false;
  mesh.raycast = () => undefined;
  return mesh;
}
