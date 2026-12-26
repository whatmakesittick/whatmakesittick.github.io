import { BufferAttribute, BufferGeometry, LineSegments, Points, Vector3 } from 'three';
import type { IUniform } from 'three';
import { seededRandom } from '@core/random';
import { LAYERS } from '../constants';
import { GLOWING, shaded } from './context';
import type { PartContext } from './context';

const SPARKS = { count: 110, seed: 107 } as const;
const STREAKS = { count: 64, seed: 13 } as const;

const SPARK_VERTEX = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime;
uniform float uLevel;
uniform float uPixel;
uniform float uDensity;
uniform vec3 uBack;
varying vec4 vLight;
void main() {
  float age = fract(aSeed.x + uTime * (.45 + .6 * aSeed.y));
  vec3 aside = vec3(aSeed.z, aSeed.w, fract(aSeed.x * 7.3)) * 2. - 1.;
  vec3 spot = uBack * (.06 + age * (.5 + 1.3 * aSeed.y)) + aside * (.03 + age * .2);
  spot.y -= age * age * .16;
  vec4 seen = modelViewMatrix * vec4(spot, 1.);
  float px = clamp(.02 * (1.2 - age) * (.5 + aSeed.w) / (uPixel * -seen.z), 1.2, 3.6);
  vLight = vec4(mix(vec3(1., .7, .28), vec3(1., .2, .03), smoothstep(0., .5, age)), pow(1. - age, 1.4) * uLevel);
  gl_PointSize = px * 2. * uDensity;
  gl_Position = projectionMatrix * seen;
}
`;

const SPARK_FRAGMENT = /* glsl */ `
uniform float uPresence;
varying vec4 vLight;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  float light = pow(max(1. - r, 0.), 1.5) * 1.1;
  gl_FragColor = vec4(vLight.rgb * vLight.a * light * uPresence, 1.);
  #include <colorspace_fragment>
}
`;

const STREAK_VERTEX = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime;
varying float vLight;
void main() {
  float way = fract(aSeed.x - uTime * (.55 + .35 * aSeed.w));
  float length2 = .12 + .22 * aSeed.w;
  vec3 spot = vec3(mix(-1.5, 1.7, way) + position.x * length2, (aSeed.y - .5) * 1.3, (aSeed.z - .5) * 1.5);
  spot.y -= spot.x * .05;
  float ends = smoothstep(0., .2, way) * smoothstep(1., .8, way);
  vLight = ends * (1. - position.x) * (.35 + .65 * aSeed.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(spot, 1.);
}
`;

const STREAK_FRAGMENT = /* glsl */ `
uniform float uPresence;
uniform float uLevel;
varying float vLight;
void main() {
  gl_FragColor = vec4(vec3(.42, .66, 1.) * vLight * uLevel * uPresence, 1.);
  #include <colorspace_fragment>
}
`;

function seeds(count: number, seed: number, repeat: number): Float32Array {
  const random = seededRandom(seed);
  const rows = Array.from({ length: count }, () => [random(), random(), random(), random()]);
  return new Float32Array(rows.flatMap((row) => Array.from({ length: repeat }, () => row).flat()));
}

export class Sparks {
  readonly points: Points;
  readonly back = new Vector3(-1, 0.4, 0);
  private readonly level: IUniform<number> = { value: 0 };

  constructor(context: PartContext, presence: IUniform<number>) {
    const { count, seed } = SPARKS;
    const geometry = context.tracker.track(new BufferGeometry());
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute('aSeed', new BufferAttribute(seeds(count, seed, 1), 4));
    const material = shaded(
      context,
      'glow',
      { uLevel: this.level, uBack: { value: this.back }, uPresence: presence },
      { vertexShader: SPARK_VERTEX, fragmentShader: SPARK_FRAGMENT, ...GLOWING },
    );
    this.points = new Points(geometry, material);
    this.points.renderOrder = LAYERS.glow;
    this.points.frustumCulled = false;
    this.points.raycast = () => undefined;
  }

  set brightness(level: number) {
    this.level.value = level;
    this.points.visible = level > 0;
  }
}

export class AirStreaks {
  readonly lines: LineSegments;
  private readonly level: IUniform<number> = { value: 0 };

  constructor(context: PartContext, presence: IUniform<number>) {
    const { count, seed } = STREAKS;
    const geometry = context.tracker.track(new BufferGeometry());
    const ends = new Float32Array(count * 6).map((_, index) => Number(index % 6 === 3));
    geometry.setAttribute('position', new BufferAttribute(ends, 3));
    geometry.setAttribute('aSeed', new BufferAttribute(seeds(count, seed, 2), 4));
    const material = shaded(
      context,
      'wings',
      { uLevel: this.level, uPresence: presence },
      { vertexShader: STREAK_VERTEX, fragmentShader: STREAK_FRAGMENT, ...GLOWING },
    );
    this.lines = new LineSegments(geometry, material);
    this.lines.renderOrder = LAYERS.links;
    this.lines.frustumCulled = false;
    this.lines.raycast = () => undefined;
  }

  set brightness(level: number) {
    this.level.value = level;
    this.lines.visible = level > 0;
  }
}
