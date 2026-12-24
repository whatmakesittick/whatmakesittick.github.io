import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MaxEquation,
  OneFactor,
  OneMinusSrcColorFactor,
  Points,
  ShaderMaterial,
  Vector2,
} from 'three';
import type { Camera, Object3D, WebGLRenderer } from 'three';
import { registered } from '@core/scene/meshes';
import type { AirId, PackingId } from '../../ids';
import { PACKING_IDS } from '../../ids';
import { OUTER, REAL_SIZE } from '../../model/geometry';
import { starList } from '../../model/packing';
import type { PartContext } from './context';
import { STAR_LOOKS, STAR_MOTION, createStarUniforms, giveStars } from './starShader';
import type { StarUniforms } from './starShader';

export interface BurstPose {
  readonly age: number | null;
  readonly phase: number;
  readonly climb: number;
  readonly air: AirId;
  readonly turn: number;
  readonly close: boolean;
  readonly compared: boolean;
}

export interface Burst {
  readonly root: Group;
  setPacking(packing: PackingId): void;
  set(pose: BurstPose): void;
}

const SPARKS = { full: 60, software: 24 } as const;
const SEGMENTS = 26;
const HEAD = { far: 2.5, close: OUTER.size * REAL_SIZE } as const;
const TRAIL_LIFE: Readonly<Record<PackingId, number>> = {
  ball: 1.15,
  double: 1.1,
  ring: 1.05,
  heart: 0.42,
};
const HEAD_SCALE: Readonly<Record<PackingId, number>> = {
  ball: 1,
  double: 0.95,
  ring: 1.15,
  heart: 1.5,
};

const DROOP = `
float droop(float age, float weight) { return weight * max(age - .32 * (1. - exp(-age / .32)), 0.); }
`;

const HEAD_VERTEX = `
${STAR_MOTION}
${STAR_LOOKS}
uniform float uPixel, uSize, uGhost;
varying vec3 vTone;
varying float vLight;
void main() {
  float age = uAge, burn = timing.y;
  vec3 place = placeOf(launch.xyz, timing.w) + starAt(launch.xyz, launch.w, age);
  vec4 seen = modelViewMatrix * vec4(place, 1.);
  float left = clamp(1. - age / burn, 0., 1.);
  float dip = 1. - .55 * exp(-pow((age - timing.z) / .03, 2.));
  float flicker = 1. - .1 * uFlicker * hash(floor(uPhase * 31. + timing.x * 7.) + timing.x * 97.);
  vTone = mix(colourAt(age), vec3(.62, .64, .7), uGhost);
  vLight = smoothstep(burn, burn - .32, age) * dip * flicker * mix(1., .4, uGhost);
  float young = mix(.4, 1., smoothstep(0., .45, age)) * step(.1, uSize) + step(uSize, .1);
  float world = young * uSize * launch.w / ${OUTER.size.toFixed(1)} * mix(.62, 1., left) * mix(4.6, 1.6, uGhost);
  float size = world * uPixel / max(-seen.z, 1e-4);
  vLight *= step(0., (modelMatrix * vec4(place, 1.)).y) * step(age, burn);
  gl_PointSize = vLight > 0. ? clamp(size, 2.5, 420.) : 0.;
  gl_Position = projectionMatrix * seen;
}
`;

const HEAD_FRAGMENT = `
varying vec3 vTone;
varying float vLight;
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  if (d > 1.) discard;
  float edge = 1. - d;
  float body = exp(-d * d * 15.);
  float halo = edge * edge * edge * .42;
  float heart = exp(-d * d * 120.);
  vec3 deep = pow(vTone, vec3(1.9));
  gl_FragColor = vec4((mix(deep, vTone, .35) * body + deep * halo + vec3(1., .93, .84) * heart * .8) * vLight, 1.);
}
`;

const STREAK_VERTEX = `
${STAR_MOTION}
${STAR_LOOKS}
${DROOP}
uniform float uPixel, uSize, uLife;
uniform vec2 uView;
varying vec4 vTrail;
varying vec3 vTone;
varying float vShare;
vec4 seenAt(float shed) {
  float age = uAge - shed;
  vec3 place = placeOf(launch.xyz, timing.w) + starAt(launch.xyz, launch.w, shed);
  place.y -= droop(age, 3.4 + 2.6 * timing.x);
  return projectionMatrix * modelViewMatrix * vec4(place, 1.);
}
void main() {
  float life = uLife * launch.w / ${OUTER.size.toFixed(1)} * (.86 + .28 * hash(timing.x * 13.));
  float newest = min(uAge, timing.y);
  float oldest = max(uAge - life, 0.);
  float share = position.y;
  float shed = mix(newest, oldest, share);
  float gap = max((newest - oldest) * .02, 1e-6);
  vec4 here = seenAt(shed), next = seenAt(shed + gap);
  vec2 along = (next.xy / next.w - here.xy / here.w) * uView;
  float run = length(along);
  vec2 side = run > 1e-5 ? vec2(-along.y, along.x) / run : vec2(1., 0.);
  float age = uAge - shed;
  float fade = clamp(age / life, 0., 1.);
  float width = uSize * .23 * pow(1. - fade, .6) * uPixel / max(here.w, 1e-4);
  float wide = clamp(width, 1.1, uView.y * .009);
  here.xy += side * position.x * wide * 2. / uView * here.w;
  vShare = position.x;
  vTone = colourAt(shed);
  float alive = step(oldest, newest) * step(.0001, newest - oldest) * step(0., here.w);
  float burnt = smoothstep(0., .35, newest - oldest);
  vTrail = vec4(shed, age, fade, alive * min(width / 1.1, 1.) * mix(.6, 1., burnt));
  gl_Position = here;
}
`;

const STREAK_FRAGMENT = `
uniform float uGrain, uWarm;
varying vec4 vTrail;
varying vec3 vTone;
varying float vShare;
float hash(float x) { return fract(sin(x * 91.345) * 47453.5453); }
void main() {
  float slot = vTrail.x * uGrain, at = floor(slot), part = smoothstep(.1, .9, fract(slot));
  float seed = floor(vTone.r * 9.) * 3.;
  float grain = mix(hash(at + seed), hash(at + 1. + seed), part);
  float core = exp(-vShare * vShare * 3.4);
  float x = vTrail.z;
  vec3 gold = mix(vec3(1., .76, .42), vec3(.86, .34, .1), smoothstep(0., .65, x));
  gold = mix(gold, vec3(.42, .11, .035), smoothstep(.5, 1., x));
  vec3 tone = mix(vTone, gold, smoothstep(0., uWarm, vTrail.y));
  float light = pow(1. - x, 1.25) * (.5 + .75 * grain * grain) * .9;
  gl_FragColor = vec4(tone * core * light * vTrail.w, 1.);
}
`;

const SPARK_VERTEX = `
${STAR_MOTION}
${STAR_LOOKS}
${DROOP}
attribute float slot;
uniform float uPixel, uSize, uLife, uCount;
varying vec3 vTone;
void main() {
  float seed = timing.x;
  float life = uLife * launch.w / ${OUTER.size.toFixed(1)} * 1.15;
  float gap = life / uCount;
  float turn = floor(uAge / gap + seed) - slot;
  float shed = (turn - seed + hash(turn + seed * 7.) * .9) * gap;
  float age = uAge - shed;
  float x = clamp(age / life, 0., 1.);
  vec3 place = placeOf(launch.xyz, timing.w) + starAt(launch.xyz, launch.w, shed);
  vec3 stray = vec3(hash(turn * 1.7 + seed), hash(turn * 2.3 + seed * 3.), hash(turn * 3.1 + seed * 5.)) - .5;
  float kind = hash(turn * 4.3 + seed * 2.);
  place += stray * uSize * (.06 + .85 * x);
  place.y -= droop(age, 3. + 6.5 * kind) * step(.5, uSize);
  vec4 seen = modelViewMatrix * vec4(place, 1.);
  float alive = step(gap, shed) * step(shed, timing.y - .08) * step(0., age);
  float twinkle = .35 + 1.1 * pow(hash(turn * 5. + seed * 11. + floor(uPhase * 19. * uFlicker)), 2.);
  vec3 gold = mix(vec3(1., .8, .48), vec3(.8, .26, .07), x);
  float light = alive * pow(1. - x, 1.2) * twinkle * smoothstep(.0, .06, x);
  float size = uSize * mix(.25, .17, x) * uPixel / max(-seen.z, 1e-4);
  vTone = gold * light * min(1., size / 1.5) * step(0., (modelMatrix * vec4(place, 1.)).y);
  gl_PointSize = light > 0. ? clamp(size, 1.5, 14.) : 0.;
  gl_Position = projectionMatrix * seen;
}
`;

const SPARK_FRAGMENT = `
varying vec3 vTone;
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  gl_FragColor = vec4(vTone * exp(-d * d * 2.6), 1.);
}
`;

const SCREEN_LIGHT = {
  transparent: true,
  depthWrite: false,
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: OneMinusSrcColorFactor,
} as const;
const BRIGHTEST_LIGHT = {
  transparent: true,
  depthWrite: false,
  blending: CustomBlending,
  blendEquation: MaxEquation,
  blendSrc: OneFactor,
  blendDst: OneFactor,
} as const;
const ADDED_LIGHT = { transparent: true, depthWrite: false, blending: AdditiveBlending } as const;

function streakShape(): BufferGeometry {
  const geometry = new BufferGeometry();
  const places: number[] = [];
  const faces: number[] = [];
  for (let step = 0; step <= SEGMENTS; step += 1) {
    const share = (step / SEGMENTS) ** 1.3;
    places.push(-1, share, 0, 1, share, 0);
    if (step === SEGMENTS) break;
    const at = step * 2;
    faces.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
  }
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(places), 3));
  geometry.setIndex(faces);
  return geometry;
}

export function buildBurst(context: PartContext): Burst {
  const { tracker, software, stillness } = context;
  const root = new Group();
  const shared: StarUniforms = createStarUniforms();
  const uView = { value: new Vector2(1, 1) };
  const uLife = { value: 1 };
  const uGrain = { value: 90 };
  const uWarm = { value: 0.12 };
  const sparksEach = software ? SPARKS.software : SPARKS.full;
  shared.uFlicker.value = stillness ? 0 : 1;
  const measure = (renderer: WebGLRenderer, _: Object3D, camera: Camera) => {
    renderer.getDrawingBufferSize(uView.value);
    shared.uPixel.value = (camera.projectionMatrix.elements[5] * uView.value.y) / 2;
  };
  const material = (
    group: 'stars' | 'trail',
    vertexShader: string,
    fragmentShader: string,
    blending: object,
    uniforms: object = {},
  ) =>
    registered(
      context,
      group,
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        ...blending,
        uniforms: { ...shared, uView, uLife, uGrain, uWarm, ...uniforms },
      }),
    );
  const capacity = Math.max(...PACKING_IDS.map((id) => starList(id).length));
  const streaks = tracker.track(
    new InstancedMesh(
      tracker.track(streakShape()),
      material('trail', STREAK_VERTEX, STREAK_FRAGMENT, SCREEN_LIGHT),
      capacity,
    ),
  );
  const still = new Matrix4();
  for (let index = 0; index < capacity; index += 1) streaks.setMatrixAt(index, still);
  const sparks = new Points(
    tracker.track(new BufferGeometry()),
    material('trail', SPARK_VERTEX, SPARK_FRAGMENT, ADDED_LIGHT, { uCount: { value: sparksEach } }),
  );
  const headShape = tracker.track(new BufferGeometry());
  const heads = new Points(
    headShape,
    material('stars', HEAD_VERTEX, HEAD_FRAGMENT, BRIGHTEST_LIGHT, { uGhost: { value: 0 } }),
  );
  const ghosts = new Points(
    headShape,
    material('stars', HEAD_VERTEX, HEAD_FRAGMENT, SCREEN_LIGHT, {
      uGhost: { value: 1 },
      uAir: { value: 1 },
    }),
  );
  const drawn = [ghosts, sparks, streaks, heads];
  drawn.forEach((object) => {
    object.frustumCulled = false;
    object.onBeforeRender = measure;
    root.add(object);
  });
  let scale = 1;
  let shown: PackingId | null = null;
  return {
    root,
    setPacking(packing) {
      if (packing === shown) return;
      shown = packing;
      [headShape, sparks.geometry, streaks.geometry].forEach((geometry) => geometry.dispose());
      const stars = starList(packing);
      const slots = Float32Array.from(
        { length: stars.length * sparksEach },
        (_, i) => i % sparksEach,
      );
      giveStars(headShape, stars, 1);
      headShape.setAttribute('position', headShape.getAttribute('launch'));
      const { geometry } = sparks;
      giveStars(geometry, stars, sparksEach);
      geometry.setAttribute('position', geometry.getAttribute('launch'));
      geometry.setAttribute('slot', new BufferAttribute(slots, 1));
      giveStars(streaks.geometry, stars, 1, InstancedBufferAttribute);
      streaks.count = stars.length;
      uLife.value = TRAIL_LIFE[packing];
      scale = HEAD_SCALE[packing];
    },
    set({ age, phase, climb, air, turn, close, compared }) {
      root.visible = age !== null;
      shared.uAge.value = age ?? 0;
      shared.uPhase.value = phase;
      shared.uClimb.value = climb;
      shared.uAir.value = air === 'on' ? 1 : 0;
      shared.uTurn.value = turn;
      shared.uSize.value = close ? HEAD.close : HEAD.far * scale;
      uGrain.value = close ? 9000 : 90;
      uWarm.value = close ? 0.002 : 0.12;
      ghosts.visible = compared;
    },
  };
}
