import { BackSide, DoubleSide, Group, Mesh, Points, SphereGeometry, Vector3 } from 'three';
import type { BufferGeometry, ShaderMaterial, ShaderMaterialParameters } from 'three';
import { FULL_TURN, lerp } from '@core/math';
import { seededRandom } from '@core/random';
import type { Random } from '@core/random';
import { SKY, WATER } from '../../model/geometry';
import { mergedLight } from '../burstLight';
import { ribbonFaces, shaped } from '../geometry/attributes';
import { onSphere } from '../geometry/sphere';
import type { PartContext } from './context';
import { NOISE, SPOT_VERTEX } from './glsl';
import { ADDED, shaded } from './material';
import type { Shaders } from './material';

export interface SkyLight {
  readonly glow: Vector3;
  readonly place: Vector3;
  readonly radius: number;
}

export interface NightLight {
  readonly uLights: { value: number };
  readonly uGlow: { value: Vector3[] };
  readonly uBurst: { value: Vector3[] };
  readonly uRadius: { value: number[] };
  readonly uTime: { value: number };
}

export interface Night {
  readonly uTime: { value: number };
  readonly lights: readonly SkyLight[];
  give(lights: readonly SkyLight[]): void;
  shaded(shaders: Shaders, more?: object, options?: ShaderMaterialParameters): ShaderMaterial;
  holdMany(many: boolean): void;
}

export const MOST_LIGHTS = 6;

function places(): { value: Vector3[] } {
  return { value: Array.from({ length: MOST_LIGHTS }, () => new Vector3()) };
}

function createNightLight(): NightLight {
  return {
    uLights: { value: 1 },
    uGlow: places(),
    uBurst: places(),
    uRadius: { value: Array<number>(MOST_LIGHTS).fill(1) },
    uTime: { value: 0 },
  };
}

export function createNight(context: PartContext): Night {
  const light = createNightLight();
  const materials: ShaderMaterial[] = [];
  let most = 1;
  let given: readonly SkyLight[] = [];
  return {
    uTime: light.uTime,
    get lights() {
      return given;
    },
    give(lights) {
      given = lights.length > most ? [mergedLight(lights)] : lights;
      light.uLights.value = given.length;
      given.forEach(({ glow, place, radius }, index) => {
        light.uGlow.value[index].copy(glow);
        light.uBurst.value[index].copy(place);
        light.uRadius.value[index] = radius;
      });
    },
    shaded(shaders, more = {}, options = {}) {
      const defines = { LIGHTS: most };
      const uniforms = { ...light, ...more };
      const material = shaded(context, 'backdrop', shaders, uniforms, { ...options, defines });
      materials.push(material);
      return material;
    },
    holdMany(many) {
      const wanted = many && !context.software ? MOST_LIGHTS : 1;
      if (wanted === most) return;
      most = wanted;
      materials.forEach((material) => {
        material.defines.LIGHTS = most;
        material.needsUpdate = true;
      });
    },
  };
}

export const LIGHTS = `
uniform int uLights;
uniform vec3 uGlow[LIGHTS], uBurst[LIGHTS];
uniform float uRadius[LIGHTS], uTime;
`;

export const EACH_LIGHT = `
#if LIGHTS > 1
  for (int i = 0; i < LIGHTS; i++) {
    if (i >= uLights) break;
#else
  {
    const int i = 0;
#endif
`;

export const SKY_TONE = `
vec3 skyTone(vec3 look) {
  float h = clamp(look.y, 0., 1.);
  vec3 sky = mix(vec3(.052, .068, .118), vec3(.011, .017, .043), pow(h, .5));
  float town = .55 + .45 * smoothstep(.1, -1., look.z);
  return sky + vec3(.125, .072, .04) * exp(-h * 8.5) * town;
}
`;

export const SKY_GLOW = `
${LIGHTS}
vec3 skyGlow(vec3 look, vec3 from, float veil) {
  float low = exp(-max(look.y, 0.) * 4.5);
  vec3 glow = vec3(0.);
  ${EACH_LIGHT}
    vec3 toward = uBurst[i] - from;
    float off = length(cross(toward, look)) / (uRadius[i] + 30.);
    float ahead = smoothstep(-.2, .3, dot(normalize(toward), look));
    glow += uGlow[i] * (.13 * exp(-off * off * .8) + (.07 + .1 * low + .1 * veil) * exp(-off * .62)) * ahead;
  }
  return glow;
}
`;

const DOME_FRAGMENT = `
varying vec3 vSpot;
${SKY_TONE}
${SKY_GLOW}
${NOISE}
void main() {
  vec3 look = normalize(vSpot - cameraPosition);
  vec3 spot = normalize(vSpot);
  vec2 high = spot.xz / (max(spot.y, 0.) + .22);
  float veil = smoothstep(.42, .9, cloud(high * vec2(1.1, 2.3) + uTime * .012)) * smoothstep(-.02, .07, spot.y);
  vec3 tone = skyTone(spot) * (1. + veil * .3) + skyGlow(look, cameraPosition, veil);
  gl_FragColor = vec4(tone + (hash(gl_FragCoord.xy) - .5) * .009, 1.);
}
`;

const LIGHT_VERTEX = `
attribute vec4 tone;
uniform float uRatio;
varying vec3 vTone;
void main() {
  vTone = tone.rgb;
  gl_PointSize = tone.a * uRatio;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;

const LIGHT_FRAGMENT = `
varying vec3 vTone;
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  gl_FragColor = vec4(vTone * exp(-d * d * 3.), 1.);
}
`;

const HILL_FRAGMENT = `
${LIGHTS}
varying vec3 vSpot;
void main() {
  vec3 glow = vec3(0.);
  ${EACH_LIGHT} glow += uGlow[i]; }
  float far = smoothstep(${SKY.nearHills}., ${SKY.farHills}., length(vSpot.xz));
  float rise = clamp(vSpot.y / 210., 0., 1.);
  vec3 tone = mix(vec3(.017, .021, .032), vec3(.04, .049, .078), far);
  tone += vec3(.03, .018, .01) * exp(-max(vSpot.y, 0.) / 26.);
  gl_FragColor = vec4(tone + glow * (.05 + .14 * rise), 1.);
}
`;

const SKY_STARS = 1100;
const RIDGE_STEPS = 540;
const RIDGES = [
  { radius: SKY.farHills, height: 215, depth: 1, trees: 0 },
  { radius: SKY.nearHills + 6, height: 82, depth: 0, trees: 8 },
] as const;
const TOWN = { lights: 330, radius: SKY.nearHills - 14, middle: -Math.PI / 2 } as const;
const TOWN_TONES = { warm: [1, 0.62, 0.28], pale: [0.9, 0.88, 0.92] } as const;

function wavy(turn: number, shift: number): number {
  return (
    Math.sin(turn * 3 + shift) * 0.46 +
    Math.sin(turn * 7 + 1.3 + shift) * 0.27 +
    Math.sin(turn * 19 + 4) * 0.1
  );
}

function ridges(): BufferGeometry {
  const random = seededRandom(31);
  const places = RIDGES.flatMap(({ radius, height, depth, trees }) =>
    Array.from({ length: RIDGE_STEPS + 1 }, (_, step) => {
      const turn = ((step % RIDGE_STEPS) / RIDGE_STEPS) * FULL_TURN;
      const x = Math.cos(turn) * radius;
      const z = Math.sin(turn) * radius;
      const top = height * (0.72 + wavy(turn, depth * 2.2) * 0.6) + random() * trees;
      return [x, depth * -70 - 2, z, x, top, z];
    }).flat(),
  );
  const faces = [0, (RIDGE_STEPS + 1) * 2].flatMap((first) => ribbonFaces(RIDGE_STEPS, first));
  return shaped({ position: [places, 3] }, faces);
}

type Light = readonly [place: Vector3, tone: readonly number[], size: number];

function skyStar(random: Random): Light {
  const place = onSphere(random, 0.06 + random() * 0.94);
  const bright = 0.16 + 0.84 * random() ** 5;
  return [
    place.multiplyScalar(SKY.dome * 0.95),
    [bright * 0.92, bright * 0.94, bright],
    lerp(1.5, 3, bright),
  ];
}

function townLight(random: Random): Light {
  const spread = (random() + random() + random() - 1.5) * 0.62;
  const turn = random() < 0.72 ? TOWN.middle + spread : random() * FULL_TURN;
  const height = 2.5 + random() ** 3.2 * 30;
  const bright = 0.35 + 0.65 * random();
  const pale = random() ** 3;
  const tone = TOWN_TONES.warm.map((share, at) => lerp(share, TOWN_TONES.pale[at], pale) * bright);
  const place = new Vector3(Math.cos(turn) * TOWN.radius, height, Math.sin(turn) * TOWN.radius);
  return [place, tone, lerp(1.8, 3.6, random() ** 2)];
}

function lights(context: PartContext, all: readonly Light[]): Points {
  const uRatio = { value: 1 };
  const geometry = context.tracker.track(
    shaped({
      position: [all.flatMap(([place]) => place.toArray()), 3],
      tone: [all.flatMap(([, tone, size]) => [...tone, size]), 4],
    }),
  );
  const material = shaded(context, 'backdrop', [LIGHT_VERTEX, LIGHT_FRAGMENT], { uRatio }, ADDED);
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.onBeforeRender = (renderer) => {
    uRatio.value = renderer.getPixelRatio();
  };
  return points;
}

export function buildNight(context: PartContext, night: Night): Group {
  const root = new Group();
  const { tracker } = context;
  const dome = new Mesh(
    tracker.track(new SphereGeometry(SKY.dome, 32, 20)),
    night.shaded([SPOT_VERTEX, DOME_FRAGMENT], {}, { side: BackSide }),
  );
  const hills = new Mesh(
    tracker.track(ridges()),
    night.shaded([SPOT_VERTEX, HILL_FRAGMENT], {}, { side: DoubleSide }),
  );
  hills.position.y = WATER.level;
  const random = seededRandom(47);
  const stars = Array.from({ length: SKY_STARS }, () => skyStar(random));
  const town = Array.from({ length: TOWN.lights }, () => townLight(random));
  root.add(dome, lights(context, stars), hills, lights(context, town));
  return root;
}
