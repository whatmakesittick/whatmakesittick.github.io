import { DoubleSide, Group, Mesh, PlaneGeometry } from 'three';
import type { Texture, Vector3 } from 'three';
import { clamp, smoothstep } from '@core/math';
import { SHELL } from '../../model/geometry';
import { BURST_FROM } from '../../model/phases';
import { shards } from '../geometry/shards';
import { KEY_DIRECTION } from '../lighting';
import type { PartContext } from './context';
import { FACING_VERTEX, NOISE } from './glsl';
import { LAID_OVER, shaded } from './material';

export interface Crack {
  readonly root: Group;
  set(pose: { phase: number; age: number | null; cut: boolean; reach: number }): void;
}

export const CRACK_FROM = BURST_FROM - 0.35;
const FIRE_HALF = 260;
const SEAM_MM = 5;
const SWELL_MM = 3.5;
const PIECES_LEAD = 1.12;
const PIECES_GONE_MM = 860;
const FIRE_GONE_MM = 330;

const PIECE_VERTEX = `
attribute vec4 middle;
attribute vec3 axis;
uniform float uSeam, uSwell, uFly, uCut;
varying vec2 vUv;
varying vec3 vOut, vPlace;
vec3 spun(vec3 p, vec3 k, float a) {
  float c = cos(a), s = sin(a);
  return p * c + cross(k, p) * s + k * dot(k, p) * (1. - c);
}
void main() {
  vUv = uv;
  float turn = uFly * .0042 * (.5 + middle.w) * middle.w;
  vec3 pivot = middle.xyz * ${SHELL.radius}.;
  vOut = spun(normalize(position), axis, turn);
  vec3 place = pivot * (1. + uSwell / ${SHELL.radius}.) + spun(position - pivot, axis, turn);
  place += middle.xyz * uFly * middle.w + vec3(0., sign(middle.y) * uSeam, 0.);
  vPlace = place;
  gl_Position = middle.z > .2 && uCut > .5 ? vec4(0.) : projectionMatrix * modelViewMatrix * vec4(place, 1.);
}
`;

const PIECE_FRAGMENT = `
uniform sampler2D map;
uniform vec3 uKey;
uniform float uFly;
varying vec2 vUv;
varying vec3 vOut, vPlace;
void main() {
  vec3 paper = pow(texture2D(map, vUv).rgb, vec3(.4545));
  vec3 out_ = normalize(vOut);
  float hot = 1. / (1. + uFly * .006);
  float inward = max(dot(-out_, normalize(vPlace)), 0.);
  vec3 cold = paper * (.34 + .62 * max(dot(out_, uKey), 0.));
  vec3 inside = vec3(1., .58, .22) * (.35 + .5 * hot) * (paper.r + .25);
  vec3 tone = gl_FrontFacing ? cold + vec3(1., .5, .18) * inward * .7 * hot : inside;
  gl_FragColor = vec4(tone, 1.);
}
`;

const FIRE = `
uniform float uSize, uHeat, uTime;
varying vec2 vSpot;
${NOISE}
void main() {
  float d = length(vSpot) / uSize;
  float swirl = cloud(vSpot * (2.2 / uSize) + uTime * 3.) * .5 + cloud(vSpot * (5. / uSize) - uTime * 4.) * .5;
  float body = smoothstep(1., .35, d + (swirl - .5) * .7) * uHeat;
  vec3 tone = mix(vec3(.75, .2, .04), vec3(1., .62, .24), smoothstep(.05, .5, body));
  tone = mix(tone, vec3(1., .93, .76), smoothstep(.45, .95, body));
  gl_FragColor = vec4(tone * body, body * .7);
}
`;

export function buildCrack(context: PartContext, kraft: Texture): Crack {
  const root = new Group();
  const numbers = {
    uSeam: { value: 0 },
    uSwell: { value: 0 },
    uFly: { value: 0 },
    uCut: { value: 0 },
    uSize: { value: 1 },
    uHeat: { value: 0 },
    uTime: { value: 0 },
    uBehind: { value: 0 },
  };
  const uKey: { value: Vector3 } = { value: KEY_DIRECTION };
  const pieces = new Mesh(
    context.tracker.track(shards(SHELL.radius)),
    shaded(
      context,
      'casing',
      [PIECE_VERTEX, PIECE_FRAGMENT],
      { ...numbers, uKey, map: { value: kraft } },
      { side: DoubleSide },
    ),
  );
  const fire = new Mesh(
    context.tracker.track(new PlaneGeometry(FIRE_HALF * 4, FIRE_HALF * 4)),
    shaded(context, 'backdrop', [FACING_VERTEX, FIRE], numbers, LAID_OVER),
  );
  [pieces, fire].forEach((mesh) => {
    mesh.frustumCulled = false;
    root.add(mesh);
  });
  return {
    root,
    set({ phase, age, cut, reach }) {
      const opening = smoothstep(phase, CRACK_FROM, BURST_FROM + 0.05);
      const flown = age === null ? 0 : reach * PIECES_LEAD;
      root.visible = phase >= (cut ? BURST_FROM : CRACK_FROM) && flown < PIECES_GONE_MM;
      numbers.uSeam.value = opening * SEAM_MM;
      numbers.uSwell.value = opening * SWELL_MM;
      numbers.uFly.value = flown;
      numbers.uCut.value = cut ? 1 : 0;
      numbers.uSize.value = SHELL.radius * 0.94 + flown * 0.42;
      numbers.uHeat.value = opening * clamp(1.1 - flown / FIRE_GONE_MM, 0, 1) ** 1.6;
      numbers.uTime.value = phase;
    },
  };
}
