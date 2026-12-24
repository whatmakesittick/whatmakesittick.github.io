import { DoubleSide, Group, Mesh, PlaneGeometry, Vector3 } from 'three';
import type { Texture } from 'three';
import { clamp, smoothstep } from '@core/math';
import { SHELL } from '../../model/geometry';
import { BURST_FROM } from '../../model/phases';
import { shards } from '../geometry/shards';
import { aimKey } from '../lighting';
import type { PartContext } from './context';
import { FlashGate } from '../flashGate';
import { FACING_VERTEX, FIRE_TONE, NOISE } from './glsl';
import { LAID_OVER, neverHit, shaded } from './material';
import { give, numbers } from './uniforms';

export interface CrackPose {
  phase: number;
  age: number | null;
  cut: boolean;
  turn: number;
  reach: number;
}

export interface Crack {
  readonly root: Group;
  set(pose: CrackPose): void;
  update(deltaSeconds: number): boolean;
}

export const CRACK_FROM = BURST_FROM - 0.35;
const FIRE_HALF = 260;
const SEAM_MM = 5;
const PIECES_LEAD = 1.12;
const PIECES_GONE_MM = 860;
const FIRE_GONE_MM = 330;
const OPENS_IN = { closed: BURST_FROM + 0.05 - CRACK_FROM, cut: 0.2 } as const;
const CALM_HEAT = 0.4;

const PIECE_VERTEX = `
attribute vec4 middle;
attribute vec3 axis;
uniform float uSeam, uFly, uCut;
varying vec2 vUv;
varying vec3 vOut;
vec3 spun(vec3 p, vec3 k, float a) {
  float c = cos(a), s = sin(a);
  return p * c + cross(k, p) * s + k * dot(k, p) * (1. - c);
}
void main() {
  vUv = uv;
  float turn = uFly * .0042 * (.5 + middle.w) * middle.w;
  vec3 pivot = middle.xyz * ${SHELL.radius}.;
  vOut = spun(normalize(position), axis, turn);
  vec3 place = pivot * (1. + uSeam * .01) + spun(position - pivot, axis, turn);
  place += middle.xyz * uFly * middle.w + vec3(0., sign(middle.y) * uSeam, 0.);
  gl_Position = middle.z > .2 && uCut > .5 ? vec4(0.) : projectionMatrix * modelViewMatrix * vec4(place, 1.);
}
`;

const PIECE_FRAGMENT = `
uniform sampler2D map;
uniform vec3 uKey;
uniform float uFly;
varying vec2 vUv;
varying vec3 vOut;
void main() {
  vec3 paper = pow(texture2D(map, vUv).rgb, vec3(.4545));
  vec3 out_ = normalize(vOut);
  float hot = 1. / (1. + uFly * .006);
  vec3 cold = paper * (.34 + .62 * max(dot(out_, uKey), 0.));
  vec3 inside = vec3(1., .58, .22) * (.35 + .5 * hot) * (paper.r + .25);
  vec3 tone = gl_FrontFacing ? cold : inside;
  gl_FragColor = vec4(tone, 1.);
}
`;

const FIRE = `
uniform float uSize, uHeat, uTime;
varying vec2 vSpot;
${NOISE}
${FIRE_TONE}
void main() {
  float d = length(vSpot) / uSize;
  float swirl = cloud(vSpot * (2.2 / uSize) + uTime * 3.) * .5 + cloud(vSpot * (5. / uSize) - uTime * 4.) * .5;
  float body = smoothstep(1., .35, d + (swirl - .5) * 1.1) * (.45 + swirl) * uHeat;
  gl_FragColor = vec4(fireTone(body) * body, body * .7);
}
`;

export function buildCrack(context: PartContext, kraft: Texture): Crack {
  const root = new Group();
  const uniforms = numbers({
    uSeam: 0,
    uFly: 0,
    uCut: 0,
    uSize: 1,
    uHeat: 0,
    uTime: 0,
  });
  const uKey = { value: new Vector3() };
  const pieces = new Mesh(
    context.tracker.track(shards(SHELL.radius)),
    shaded(
      context,
      'casing',
      [PIECE_VERTEX, PIECE_FRAGMENT],
      { ...uniforms, uKey, map: { value: kraft } },
      { side: DoubleSide },
    ),
  );
  const fire = new Mesh(
    context.tracker.track(new PlaneGeometry(FIRE_HALF * 4, FIRE_HALF * 4)),
    shaded(context, 'backdrop', [FACING_VERTEX, FIRE], uniforms, LAID_OVER),
  );
  [pieces, fire].forEach((mesh) => {
    mesh.frustumCulled = false;
    mesh.raycast = neverHit;
    root.add(mesh);
  });
  const gate = new FlashGate();
  const most = context.stillness ? CALM_HEAT : 1;
  let heat = 0;
  return {
    root,
    set({ phase, age, cut, turn, reach }) {
      const from = cut ? BURST_FROM : CRACK_FROM;
      const opening = smoothstep(phase, from, from + (cut ? OPENS_IN.cut : OPENS_IN.closed));
      const flown = age === null ? 0 : reach * PIECES_LEAD;
      root.visible = phase >= from && flown < PIECES_GONE_MM;
      root.rotation.y = turn;
      aimKey(uKey.value, turn);
      give(uniforms, {
        uSeam: opening * SEAM_MM,
        uFly: flown,
        uCut: cut ? 1 : 0,
        uSize: SHELL.radius * 0.94 + flown * 0.42,
        uTime: phase,
      });
      heat = opening * clamp(1.1 - flown / FIRE_GONE_MM, 0, 1) ** 1.6 * most;
    },
    update(deltaSeconds) {
      give(uniforms, { uHeat: gate.advance(root.visible ? heat : 0, deltaSeconds) });
      return gate.moving;
    },
  };
}
