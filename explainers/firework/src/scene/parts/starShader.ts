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
vec3 turned(vec3 p) {
  float c = cos(uTurn), s = sin(uTurn);
  return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s);
}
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
  return turned(start / speed * far - vec3(0., fall, 0.));
}
float hash(float x) { return fract(sin(x * 91.345) * 47453.5453); }
`;

export const STAR_LOOKS = `
attribute vec4 launch, timing;
attribute float palette;
uniform vec3 uFirst[4], uSecond[4];
uniform float uAge, uPhase, uFlicker, uPixel, uSize;
vec3 placeAt(float shed) {
  return turned(launch.xyz / max(length(launch.xyz), 1e-4) * timing.w) + starAt(launch.xyz, launch.w, shed);
}
vec4 seenAt(vec3 place) { return projectionMatrix * modelViewMatrix * vec4(place, 1.); }
float dry(vec3 place) { return step(0., (modelMatrix * vec4(place, 1.)).y); }
vec3 colourAt(float age) {
  int id = int(palette + .5);
  return mix(uFirst[id], uSecond[id], smoothstep(-.035, .035, age - timing.z));
}
`;

type Layer = 'first' | 'second';

export function shownColor(color: string): Vector3 {
  const { r, g, b } = new Color(color).convertLinearToSRGB();
  return new Vector3(r, g, b);
}

function shownColors(layer: Layer): { value: Vector3[] } {
  return { value: PALETTE_IDS.map((id) => shownColor(STAR_COLORS[id][layer])) };
}

export function meanTone(packing: PackingId, layer: Layer): Vector3 {
  const stars = starList(packing);
  return stars
    .reduce((sum, { palette }) => sum.add(shownColor(STAR_COLORS[palette][layer])), new Vector3())
    .divideScalar(stars.length);
}

export function starColours() {
  return { uFirst: shownColors('first'), uSecond: shownColors('second') };
}

const SEED_STEP = 0.6180339887;

type Attribute = typeof BufferAttribute | typeof InstancedBufferAttribute;

export function giveStars(
  geometry: BufferGeometry,
  stars: readonly Star[],
  repeats: number,
  Kind: Attribute = BufferAttribute,
): void {
  const give = (name: string, size: number, valuesOf: (star: Star) => readonly number[]) => {
    const values = stars.flatMap((star) => Array<readonly number[]>(repeats).fill(valuesOf(star)));
    geometry.setAttribute(name, new Kind(new Float32Array(values.flat()), size));
  };
  give('launch', 4, ({ direction, speed, size }) => [...direction.map((x) => x * speed), size]);
  give('timing', 4, ({ id, burn, changeAt, place }) => [
    (id * SEED_STEP) % 1,
    burn,
    changeAt,
    Math.hypot(...place) / MM_PER_M,
  ]);
  give('palette', 1, ({ palette }) => [PALETTE_IDS.indexOf(palette)]);
}
