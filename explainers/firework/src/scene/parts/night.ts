import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  Points,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { FULL_TURN, lerp } from '@core/math';
import { seededRandom } from '@core/random';
import type { Random } from '@core/random';
import { registered } from '@core/scene/meshes';
import { SKY, WATER } from '../../model/geometry';
import type { PartContext } from './context';

export interface NightLight {
  readonly uGlow: { value: Vector3 };
  readonly uBurst: { value: Vector3 };
  readonly uRadius: { value: number };
  readonly uTime: { value: number };
}

export function createNightLight(): NightLight {
  return {
    uGlow: { value: new Vector3() },
    uBurst: { value: new Vector3() },
    uRadius: { value: 1 },
    uTime: { value: 0 },
  };
}

export const SKY_TONE = `
vec3 skyTone(vec3 look) {
  float h = clamp(look.y, 0., 1.);
  vec3 sky = mix(vec3(.052, .068, .118), vec3(.011, .017, .043), pow(h, .5));
  float town = .55 + .45 * smoothstep(.1, -1., look.z);
  return sky + vec3(.125, .072, .04) * exp(-h * 8.5) * town;
}
`;

const DOME_VERTEX = `
varying vec3 vWorld;
void main() {
  vWorld = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;

const DOME_FRAGMENT = `
uniform vec3 uGlow, uBurst;
uniform float uRadius;
varying vec3 vWorld;
${SKY_TONE}
float noise(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 look = normalize(vWorld - cameraPosition);
  vec3 toward = uBurst - cameraPosition;
  float off = length(cross(toward, look)) / (uRadius + 30.);
  float ahead = smoothstep(-.2, .3, dot(normalize(toward), look));
  vec3 lit = uGlow * (.052 * exp(-off * off * .9) + .03 * exp(-off * .8)) * ahead;
  vec3 tone = skyTone(normalize(vWorld)) + lit;
  gl_FragColor = vec4(tone + (noise(gl_FragCoord.xy) - .5) * .009, 1.);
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

const HILL_VERTEX = `
attribute float depth;
varying vec3 vPlace;
varying float vDepth;
void main() {
  vPlace = position;
  vDepth = depth;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;

const HILL_FRAGMENT = `
uniform vec3 uGlow;
varying vec3 vPlace;
varying float vDepth;
void main() {
  vec3 near = vec3(.017, .021, .032), far = vec3(.04, .049, .078);
  float rise = clamp(vPlace.y / 210., 0., 1.);
  vec3 tone = mix(near, far, vDepth) + vec3(.03, .018, .01) * exp(-vPlace.y / 26.);
  gl_FragColor = vec4(tone + uGlow * (.02 + .05 * rise), 1.);
}
`;

const SKY_STARS = 620;
const RIDGE_STEPS = 540;
const RIDGES = [
  { radius: SKY.farHills, height: 215, depth: 1, trees: 0 },
  { radius: SKY.nearHills + 6, height: 82, depth: 0, trees: 8 },
] as const;
const TOWN = { lights: 330, radius: SKY.nearHills - 14, middle: -Math.PI / 2 } as const;
const TOWN_TONES: readonly (readonly [number, number, number])[] = [
  [1, 0.7, 0.36],
  [1, 0.62, 0.28],
  [1, 0.84, 0.6],
  [0.78, 0.86, 1],
];

function wavy(turn: number, shift: number): number {
  return (
    Math.sin(turn * 3 + shift) * 0.46 +
    Math.sin(turn * 7 + 1.3 + shift) * 0.27 +
    Math.sin(turn * 19 + 4) * 0.1
  );
}

function ridges(): BufferGeometry {
  const places: number[] = [];
  const depths: number[] = [];
  const faces: number[] = [];
  const random = seededRandom(31);
  RIDGES.forEach(({ radius, height, depth, trees }) => {
    const first = depths.length;
    for (let step = 0; step <= RIDGE_STEPS; step += 1) {
      const turn = ((step % RIDGE_STEPS) / RIDGE_STEPS) * FULL_TURN;
      const x = Math.cos(turn) * radius;
      const z = Math.sin(turn) * radius;
      const top = height * (0.72 + wavy(turn, depth * 2.2) * 0.6) + random() * trees;
      places.push(x, depth * -70 - 2, z, x, top, z);
      depths.push(depth, depth);
      if (step === RIDGE_STEPS) break;
      const at = first + step * 2;
      faces.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(places), 3));
  geometry.setAttribute('depth', new BufferAttribute(new Float32Array(depths), 1));
  geometry.setIndex(faces);
  return geometry;
}

type Light = readonly [place: Vector3, tone: readonly [number, number, number], size: number];

function skyStar(random: Random): Light {
  const turn = random() * FULL_TURN;
  const y = 0.06 + random() * 0.94;
  const flat = Math.sqrt(1 - y * y);
  const place = new Vector3(Math.cos(turn) * flat, y, Math.sin(turn) * flat);
  const bright = 0.12 + 0.62 * random() ** 4;
  const tone = [bright * lerp(0.85, 1, random()), bright * 0.94, bright] as const;
  return [place.multiplyScalar(SKY.dome * 0.95), tone, lerp(1.5, 2.6, bright)];
}

function townLight(random: Random): Light {
  const spread = (random() + random() + random() - 1.5) * 0.62;
  const turn = random() < 0.72 ? TOWN.middle + spread : random() * FULL_TURN;
  const height = 2.5 + random() ** 3.2 * 30;
  const bright = 0.35 + 0.65 * random();
  const [red, green, blue] = TOWN_TONES[Math.floor(random() ** 1.6 * TOWN_TONES.length)];
  const place = new Vector3(Math.cos(turn) * TOWN.radius, height, Math.sin(turn) * TOWN.radius);
  return [place, [red * bright, green * bright, blue * bright], lerp(1.8, 3.6, random() ** 2)];
}

function lights(context: PartContext, all: readonly Light[], ratio: { value: number }): Points {
  const geometry = context.tracker.track(new BufferGeometry());
  const places = all.flatMap(([place]) => place.toArray());
  const tones = all.flatMap(([, tone, size]) => [...tone, size]);
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(places), 3));
  geometry.setAttribute('tone', new BufferAttribute(new Float32Array(tones), 4));
  const material = registered(
    context,
    'backdrop',
    new ShaderMaterial({
      vertexShader: LIGHT_VERTEX,
      fragmentShader: LIGHT_FRAGMENT,
      uniforms: { uRatio: ratio },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  );
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.onBeforeRender = (renderer) => {
    ratio.value = renderer.getPixelRatio();
  };
  return points;
}

export function buildNight(context: PartContext, light: NightLight): Group {
  const root = new Group();
  const { tracker } = context;
  const shader = (
    vertexShader: string,
    fragmentShader: string,
    side: typeof BackSide | typeof DoubleSide,
  ) =>
    registered(
      context,
      'backdrop',
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        side,
        uniforms: { ...light },
      }),
    );
  const dome = new Mesh(
    tracker.track(new SphereGeometry(SKY.dome, 32, 20)),
    shader(DOME_VERTEX, DOME_FRAGMENT, BackSide),
  );
  const hills = new Mesh(tracker.track(ridges()), shader(HILL_VERTEX, HILL_FRAGMENT, DoubleSide));
  hills.position.y = WATER.level;
  const random = seededRandom(47);
  const ratio = { value: 1 };
  root.add(
    dome,
    lights(
      context,
      Array.from({ length: SKY_STARS }, () => skyStar(random)),
      ratio,
    ),
    hills,
    lights(
      context,
      Array.from({ length: TOWN.lights }, () => townLight(random)),
      ratio,
    ),
  );
  return root;
}
