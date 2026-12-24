import {
  BufferAttribute,
  BufferGeometry,
  Group,
  InstancedBufferAttribute,
  MaxEquation,
  OneFactor,
  Points,
  Vector2,
} from 'three';
import type { Camera, Object3D, WebGLRenderer } from 'three';
import type { AirId, PackingId } from '../../ids';
import { PACKING_IDS } from '../../ids';
import { OUTER, REAL_SIZE } from '../../model/geometry';
import { starList } from '../../model/packing';
import type { PartContext } from './context';
import { crowd } from './crowd';
import { ribbonFaces, shaped } from '../geometry/attributes';
import { ADDED, MIXED, SCREEN_LIGHT, shaded } from './material';
import { STAR_LOOKS, STAR_MOTION, giveStars, starColours } from './starShader';
import { give, numbers } from './uniforms';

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
  readonly bright: Group;
  setPacking(packing: PackingId): void;
  set(pose: BurstPose): void;
}

const SPARKS = { full: 60, software: 24 } as const;
const SEGMENTS = 26;
const HEAD = { far: 2.5, close: OUTER.size * REAL_SIZE } as const;
const TRAIL_LIFE: Readonly<Record<PackingId, number>> = {
  ball: 1.5,
  double: 0.5,
  ring: 1.4,
  heart: 0.42,
  smiley: 0.3,
  star: 0.42,
  spiral: 0.3,
};
const COMPARED_TRAIL_LIFE = 0.35;
const HEAD_SCALE: Readonly<Record<PackingId, number>> = {
  ball: 1,
  double: 1.25,
  ring: 1.15,
  heart: 1.5,
  smiley: 1.4,
  star: 1.4,
  spiral: 1.4,
};

const DROOP = `
float droop(float age, float weight) { return weight * max(age - .32 * (1. - exp(-age / .32)), 0.); }
`;

const HEAD_VERTEX = `
${STAR_MOTION}
${STAR_LOOKS}
uniform float uGhost;
varying vec3 vTone;
varying float vLight;
void main() {
  float age = uAge, burn = timing.y;
  vec3 place = placeAt(age);
  gl_Position = seenAt(place);
  float left = clamp(1. - age / burn, 0., 1.);
  float dip = 1. - .55 * exp(-pow((age - timing.z) / .03, 2.));
  float flicker = 1. - .1 * uFlicker * hash(floor(uPhase * 31. + timing.x * 7.) + timing.x * 97.);
  float spent = smoothstep(burn - .2, burn, age);
  vTone = mix(mix(colourAt(age), vec3(1., .5, .18), spent), vec3(.86, .9, 1.), uGhost);
  vLight = max(smoothstep(burn, burn - .32, age), .34 * spent * exp((burn - age) * 1.6)) * dip * flicker * mix(1., 1.15, uGhost);
  float young = mix(.4, 1., smoothstep(0., .45, age)) * step(.1, uSize) + step(uSize, .1);
  float world = young * uSize * launch.w / ${OUTER.size.toFixed(1)} * mix(.62, 1., left) * mix(9.5, 8.5, uGhost);
  vLight *= dry(place);
  gl_PointSize = vLight > 0. ? clamp(world * uPixel / gl_Position.w, 2.5, 420.) : 0.;
}
`;

const HEAD_FRAGMENT = `
varying vec3 vTone;
varying float vLight;
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  if (d > 1.) discard;
  float edge = 1. - d;
  float body = exp(-d * d * 60.);
  float halo = edge * edge * (.2 + .5 * exp(-d * 7.));
  float heart = exp(-d * d * 420.);
  vec3 deep = pow(vTone, vec3(1.9));
  gl_FragColor = vec4((mix(deep, vTone, .35) * body + deep * halo + vec3(1., .93, .84) * heart * .8) * vLight, 1.);
}
`;

const STREAK_VERTEX = `
${STAR_MOTION}
${STAR_LOOKS}
${DROOP}
uniform float uLife;
uniform vec2 uView;
varying vec4 vTrail;
varying vec3 vTone;
varying float vShare;
vec4 shedAt(float shed) {
  vec3 place = placeAt(shed);
  place.y -= droop(uAge - shed, 3.4 + 2.6 * timing.x);
  return seenAt(place);
}
void main() {
  float life = uLife * launch.w / ${OUTER.size.toFixed(1)} * (.86 + .28 * hash(timing.x * 13.));
  float newest = min(uAge, timing.y);
  float oldest = max(uAge - life, 0.);
  float share = position.y;
  float shed = mix(newest, oldest, share);
  float gap = max((newest - oldest) * .02, 1e-6);
  vec4 here = shedAt(shed), next = shedAt(shed + gap);
  vec2 along = (next.xy / next.w - here.xy / here.w) * uView;
  float run = length(along);
  vec2 side = run > 1e-5 ? vec2(-along.y, along.x) / run : vec2(1., 0.);
  float age = uAge - shed;
  float fade = clamp(age / life, 0., 1.);
  float width = uSize * .3 * pow(1. - fade, .7) * uPixel / max(here.w, 1e-4);
  float wide = clamp(width, 1.1, uView.y * .0035);
  here.xy += side * position.x * wide * 2. / uView * here.w;
  vShare = position.x;
  vTone = colourAt(shed);
  float alive = step(.0001, newest - oldest) * step(0., here.w) * smoothstep(-.001, .25 * uAge, shed);
  float burnt = smoothstep(0., .5, newest - oldest);
  vTrail = vec4(shed, age, fade, alive * min(width / 1.1, 1.) * mix(.4, 1., burnt));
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
  vec3 gold = mix(vec3(1., .68, .32), vec3(.86, .34, .1), smoothstep(0., .65, x));
  gold = mix(gold, vec3(.42, .11, .035), smoothstep(.5, 1., x));
  vec3 tone = mix(vTone, gold, smoothstep(0., uWarm, vTrail.y));
  float light = (pow(1. - x, 1.5) + .7 * exp(-x * 9.)) * (.62 + .7 * grain * grain);
  gl_FragColor = vec4(min(tone * core * light * vTrail.w, 1.), 1.);
}
`;

const SPARK_VERTEX = `
${STAR_MOTION}
${STAR_LOOKS}
${DROOP}
attribute float slot;
uniform float uLife, uCount;
varying vec3 vTone;
void main() {
  float seed = timing.x;
  float life = uLife * launch.w / ${OUTER.size.toFixed(1)} * 1.15;
  float gap = life / uCount;
  float turn = floor(uAge / gap + seed) - slot;
  float shed = (turn - seed + hash(turn + seed * 7.) * .9) * gap;
  float age = uAge - shed;
  float x = clamp(age / life, 0., 1.);
  vec3 place = placeAt(shed);
  vec3 stray = vec3(hash(turn * 1.7 + seed), hash(turn * 2.3 + seed * 3.), hash(turn * 3.1 + seed * 5.)) - .5;
  float kind = hash(turn * 4.3 + seed * 2.);
  place += stray * uSize * (.06 + .85 * x);
  place.y -= droop(age, 3. + 6.5 * kind) * step(.5, uSize);
  gl_Position = seenAt(place);
  float alive = step(gap, shed) * step(shed, timing.y - .08) * step(0., age);
  float twinkle = .5 + 1.5 * pow(hash(turn * 5. + seed * 11. + floor(uPhase * 19. * uFlicker)), 2.);
  vec3 gold = mix(vec3(1., .74, .4), vec3(.8, .26, .07), x);
  float light = alive * pow(1. - x, 1.2) * twinkle * smoothstep(.0, .06, x);
  float size = uSize * mix(.25, .17, x) * uPixel / gl_Position.w;
  vTone = gold * light * min(1., size / 1.5) * dry(place);
  gl_PointSize = light > 0. ? clamp(size, 1.5, 14.) : 0.;
}
`;

const SPARK_FRAGMENT = `
varying vec3 vTone;
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  gl_FragColor = vec4(vTone * exp(-d * d * 2.6), 1.);
}
`;

const BRIGHTEST_LIGHT = { ...MIXED, blendEquation: MaxEquation, blendDst: OneFactor } as const;

function streakShape(): BufferGeometry {
  const places = Array.from({ length: SEGMENTS + 1 }, (_, step) => {
    const share = (step / SEGMENTS) ** 1.3;
    return [-1, share, 0, 1, share, 0];
  }).flat();
  return shaped({ position: [places, 3] }, ribbonFaces(SEGMENTS));
}

interface StarShapes {
  readonly heads: BufferGeometry;
  readonly sparks: BufferGeometry;
  readonly streaks: BufferGeometry;
}

export type ShapesOf = (packing: PackingId) => StarShapes;

function sparksOf({ software }: PartContext): number {
  return software ? SPARKS.software : SPARKS.full;
}

function startingPlaces(geometry: BufferGeometry): void {
  geometry.setAttribute('position', geometry.getAttribute('launch'));
}

function makeShapes(packing: PackingId, sparksEach: number): StarShapes {
  const stars = starList(packing);
  const [heads, sparks, streaks] = [new BufferGeometry(), new BufferGeometry(), streakShape()];
  const slots = Float32Array.from({ length: stars.length * sparksEach }, (_, i) => i % sparksEach);
  giveStars(heads, stars, 1);
  startingPlaces(heads);
  giveStars(sparks, stars, sparksEach);
  startingPlaces(sparks);
  sparks.setAttribute('slot', new BufferAttribute(slots, 1));
  giveStars(streaks, stars, 1, InstancedBufferAttribute);
  return { heads, sparks, streaks };
}

export function starShapes(context: PartContext): ShapesOf {
  const made = new Map<PackingId, StarShapes>();
  return (packing) => {
    const known = made.get(packing);
    if (known) return known;
    const shapes = makeShapes(packing, sparksOf(context));
    Object.values(shapes).forEach((shape: BufferGeometry) => context.tracker.track(shape));
    made.set(packing, shapes);
    return shapes;
  };
}

export function buildBurst(context: PartContext, shapesOf: ShapesOf): Burst {
  const { stillness } = context;
  const root = new Group();
  const bright = new Group();
  const uView = { value: new Vector2(1, 1) };
  const uniforms = numbers({
    uAir: 1,
    uClimb: 0,
    uTurn: 0,
    uAge: 0,
    uPhase: 0,
    uFlicker: stillness ? 0 : 1,
    uPixel: 1,
    uSize: 1,
    uLife: 1,
    uGrain: 90,
    uWarm: 0.12,
    uCount: sparksOf(context),
    uGhost: 0,
  });
  const shared = { ...uniforms, ...starColours(), uView };
  const measure = (renderer: WebGLRenderer, _: Object3D, camera: Camera) => {
    const target = renderer.getRenderTarget();
    if (target) uView.value.set(target.width, target.height);
    else renderer.getDrawingBufferSize(uView.value);
    uniforms.uPixel.value = (camera.projectionMatrix.elements[5] * uView.value.y) / 2;
  };
  const capacity = Math.max(...PACKING_IDS.map((id) => starList(id).length));
  const streaks = crowd(
    context,
    new BufferGeometry(),
    shaded(context, 'trail', [STREAK_VERTEX, STREAK_FRAGMENT], shared, SCREEN_LIGHT),
    capacity,
  );
  const sparks = new Points(
    new BufferGeometry(),
    shaded(context, 'trail', [SPARK_VERTEX, SPARK_FRAGMENT], shared, ADDED),
  );
  const heads = new Points(
    new BufferGeometry(),
    shaded(context, 'stars', [HEAD_VERTEX, HEAD_FRAGMENT], shared, BRIGHTEST_LIGHT),
  );
  const ghosts = new Points(
    heads.geometry,
    shaded(
      context,
      'stars',
      [HEAD_VERTEX, HEAD_FRAGMENT],
      { ...shared, ...numbers({ uGhost: 1, uAir: 1 }) },
      SCREEN_LIGHT,
    ),
  );
  [ghosts, sparks, streaks, heads].forEach((object) => {
    object.frustumCulled = false;
    object.onBeforeRender = measure;
  });
  bright.add(streaks, heads);
  root.add(ghosts, sparks, bright);
  let scale = 1;
  let life = 1;
  let shown: PackingId | null = null;
  return {
    root,
    bright,
    setPacking(packing) {
      if (packing === shown) return;
      shown = packing;
      const shapes = shapesOf(packing);
      heads.geometry = shapes.heads;
      ghosts.geometry = shapes.heads;
      sparks.geometry = shapes.sparks;
      streaks.geometry = shapes.streaks;
      streaks.count = starList(packing).length;
      life = TRAIL_LIFE[packing];
      scale = HEAD_SCALE[packing];
    },
    set({ age, phase, climb, air, turn, close, compared }) {
      root.visible = age !== null;
      bright.visible = age !== null;
      give(uniforms, {
        uAge: age ?? 0,
        uPhase: phase,
        uClimb: climb,
        uAir: air === 'on' ? 1 : 0,
        uTurn: turn,
        uLife: compared ? COMPARED_TRAIL_LIFE : life,
        uSize: close ? HEAD.close : HEAD.far * scale,
        uGrain: close ? 9000 : 90,
        uWarm: close ? 0.002 : 0.12,
      });
      ghosts.visible = compared;
    },
  };
}
