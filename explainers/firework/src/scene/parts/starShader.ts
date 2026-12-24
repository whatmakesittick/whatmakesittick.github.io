import type { BufferGeometry, InstancedBufferAttribute } from 'three';
import { BufferAttribute, Color, Vector3 } from 'three';
import { glslFloat } from '@core/scene/shaderPatch';
import { PALETTE_IDS } from '../../ids';
import type { PackingId, Star } from '../../ids';
import { MM_PER_M, OUTER } from '../../model/geometry';
import { starList } from '../../model/packing';
import { GRAVITY, OUTER_BURN, OUTER_DRAG, SHRINK_LOSS, SINK } from '../../model/starMotion';
import { STAR_COLORS } from '../../theme';

const f = (value: number) => glslFloat(value, 6);

export const STAR_MOTION = `
uniform float uAir, uClimb, uTurn;
vec3 starAt(vec3 launch, float size, float age) {
  vec3 start = launch + vec3(0., uClimb, 0.);
  float speed = max(length(start), 1e-4);
  float burn = ${f(OUTER_BURN / OUTER.size)} * size;
  float t = clamp(age, 0., burn * 1.1);
  float drag = ${f(OUTER_DRAG * OUTER.size)} / size;
  float braked = log(1. + drag * speed * t) / drag * (1. - ${f(SHRINK_LOSS)} * t / burn);
  float free = max(age, 0.);
  float far = mix(speed * free, braked, uAir);
  float fall = mix(${f(GRAVITY / 2)} * free * free, ${f(SINK.metres)} * pow(free, ${f(SINK.power)}), uAir);
  vec3 p = start / speed * far - vec3(0., fall, 0.);
  float c = cos(uTurn), s = sin(uTurn);
  return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s);
}
vec3 placeOf(vec3 launch, float far) {
  vec3 p = launch / max(length(launch), 1e-4) * far;
  float c = cos(uTurn), s = sin(uTurn);
  return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s);
}
float hash(float x) { return fract(sin(x * 91.345) * 47453.5453); }
`;

export const STAR_LOOKS = `
attribute vec4 launch, timing;
attribute float palette;
uniform vec3 uFirst[4], uSecond[4];
uniform float uAge, uPhase, uFlicker;
vec3 colourAt(float age) {
  int id = int(palette + .5);
  return mix(uFirst[id], uSecond[id], smoothstep(-.035, .035, age - timing.z));
}
`;

export interface StarUniforms {
  readonly uAir: { value: number };
  readonly uClimb: { value: number };
  readonly uTurn: { value: number };
  readonly uAge: { value: number };
  readonly uPhase: { value: number };
  readonly uFlicker: { value: number };
  readonly uPixel: { value: number };
  readonly uSize: { value: number };
  readonly uFirst: { value: Vector3[] };
  readonly uSecond: { value: Vector3[] };
}

export function shownColor(color: string): Vector3 {
  const { r, g, b } = new Color(color).convertLinearToSRGB();
  return new Vector3(r, g, b);
}

function shownColors(layer: 'first' | 'second'): Vector3[] {
  return PALETTE_IDS.map((id) => shownColor(STAR_COLORS[id][layer]));
}

interface MeanTone {
  readonly first: Vector3;
  readonly second: Vector3;
}

const means = new Map<PackingId, MeanTone>();

export function meanTone(packing: PackingId): MeanTone {
  const known = means.get(packing);
  if (known) return known;
  const stars = starList(packing);
  const mean = (layer: 'first' | 'second') =>
    stars
      .reduce((sum, { palette }) => sum.add(shownColor(STAR_COLORS[palette][layer])), new Vector3())
      .divideScalar(stars.length);
  const tone = { first: mean('first'), second: mean('second') };
  means.set(packing, tone);
  return tone;
}

export function createStarUniforms(): StarUniforms {
  return {
    uAir: { value: 1 },
    uClimb: { value: 0 },
    uTurn: { value: 0 },
    uAge: { value: 0 },
    uPhase: { value: 0 },
    uFlicker: { value: 1 },
    uPixel: { value: 1 },
    uSize: { value: 1 },
    uFirst: { value: shownColors('first') },
    uSecond: { value: shownColors('second') },
  };
}

const SEED_STEP = 0.6180339887;

function launchOf({ direction, speed, size }: Star): readonly number[] {
  return [...direction.map((share) => share * speed), size];
}

function timingOf({ id, burn, changeAt, place }: Star): readonly number[] {
  return [(id * SEED_STEP) % 1, burn, changeAt, Math.hypot(...place) / MM_PER_M];
}

type Attribute = typeof BufferAttribute | typeof InstancedBufferAttribute;

export function giveStars(
  geometry: BufferGeometry,
  stars: readonly Star[],
  repeats: number,
  Kind: Attribute = BufferAttribute,
): BufferGeometry {
  const count = stars.length * repeats;
  const launch = new Float32Array(count * 4);
  const timing = new Float32Array(count * 4);
  const palette = new Float32Array(count);
  stars.forEach((star, index) => {
    const flight = launchOf(star);
    const times = timingOf(star);
    const colour = PALETTE_IDS.indexOf(star.palette);
    for (let copy = 0; copy < repeats; copy += 1) {
      const at = index * repeats + copy;
      launch.set(flight, at * 4);
      timing.set(times, at * 4);
      palette[at] = colour;
    }
  });
  geometry.setAttribute('launch', new Kind(launch, 4));
  geometry.setAttribute('timing', new Kind(timing, 4));
  geometry.setAttribute('palette', new Kind(palette, 1));
  return geometry;
}
