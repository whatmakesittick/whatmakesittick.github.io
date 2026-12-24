import { CircleGeometry, Group, Mesh, PlaneGeometry, SphereGeometry } from 'three';
import { OUTER, STAR_CUT_SCALE } from '../../model/geometry';
import { CHANGE_SHARE } from '../../model/starMotion';
import { STAR_COLORS } from '../../theme';
import type { PartContext } from './context';
import { FACING_VERTEX, NOISE } from './glsl';
import { ADDED, shaded } from './material';
import { shownColor } from './starShader';

export interface CutStar {
  readonly root: Group;
  set(pose: { share: number; changed: number; phase: number; tint: number }): void;
}

export const STAR_RADIUS = (OUTER.size / 2) * STAR_CUT_SCALE;
export const CORE_SHARE = 1 - CHANGE_SHARE;
const HALO = 2.6;
const POSED = [0.42, -0.34, 0] as const;
const DULL = { first: '#8a8178', second: '#5f5952' } as const;

const FACE_VERTEX = `
varying vec3 vSpot;
void main() {
  vSpot = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;

const HOT = `
uniform vec3 uFirst, uSecond;
uniform float uShare, uChanged, uTime;
vec3 burning() { return mix(uFirst, uSecond, uChanged); }
`;

const FACE = `
uniform vec3 uDullFirst, uDullSecond;
uniform float uTint;
varying vec3 vSpot;
${HOT}
${NOISE}
void main() {
  float r = length(vSpot.xy);
  float turn = atan(vSpot.y, vSpot.x);
  float ragged = (cloud(vec2(turn * 5. + 9., uShare * 9.)) - .5) * .035;
  float left = uShare + ragged;
  if (r > left) discard;
  float grit = cloud(vSpot.xy * 13.) * .6 + hash(floor(vSpot.xy * 72.)) * .4;
  float seam = r - ${CORE_SHARE.toFixed(2)} - (cloud(vSpot.xy * 9.) - .5) * .02;
  float inner = smoothstep(.012, -.012, seam);
  vec3 dyed = mix(uFirst, uSecond, inner) * .66, dull = mix(uDullFirst, uDullSecond, inner);
  vec3 tone = mix(dull, dyed, uTint) * (.5 + .62 * grit);
  tone *= 1. - .55 * exp(-seam * seam * 2600.);
  tone *= .8 + .28 * smoothstep(-.9, .9, vSpot.y - vSpot.x);
  float depth = left - r;
  float rim = exp(-depth * 34.), warm = exp(-depth * 9.);
  tone += burning() * (warm * .55 + rim * .9) + vec3(1., .94, .82) * exp(-depth * 62.);
  gl_FragColor = vec4(tone, 1.);
}
`;

const BACK = `
varying vec3 vSpot;
${HOT}
${NOISE}
void main() {
  float flame = cloud(vSpot.xy * 5. + vSpot.z * 4. + uTime * .5);
  vec3 tone = burning() * (.55 + .7 * flame) + vec3(1., .9, .7) * smoothstep(.55, .95, flame) * .6;
  gl_FragColor = vec4(tone, 1.);
}
`;

const GLOW = `
varying vec2 vSpot;
${HOT}
${NOISE}
void main() {
  float r = length(vSpot), away = r - uShare;
  float turn = atan(vSpot.y, vSpot.x);
  float lick = cloud(vec2(turn * 3.2 + 20., r * 2.4 - uTime * .9));
  float near = max(away, 0.);
  float flame = exp(-near * (9. - 5. * lick)) * .8 + exp(-near * 2.6) * .2;
  vec2 cell = vec2(turn * 17., r * 4.2 - uTime * (1.4 + hash(vec2(floor(turn * 17.), 4.))));
  float seed = hash(floor(cell));
  vec2 at = fract(cell) - .5;
  float spark = step(.8, seed) * smoothstep(.34, 0., length(at * vec2(r * 2.1, .9))) * exp(-near * 1.7);
  float fade = smoothstep(${HALO.toFixed(1)}, 1.4, r) * smoothstep(0., .07, uShare);
  vec3 tone = burning() * flame + vec3(1., .74, .4) * spark * .9;
  gl_FragColor = vec4(tone * fade, 1.);
}
`;

export function buildCutStar(context: PartContext): CutStar {
  const { tracker } = context;
  const root = new Group();
  const uniforms = {
    uFirst: { value: shownColor(STAR_COLORS.ball.first) },
    uSecond: { value: shownColor(STAR_COLORS.ball.second) },
    uDullFirst: { value: shownColor(DULL.first) },
    uDullSecond: { value: shownColor(DULL.second) },
    uShare: { value: 1 },
    uChanged: { value: 0 },
    uTime: { value: 0 },
    uTint: { value: 1 },
    uBehind: { value: 1.3 },
  };
  const back = new Mesh(
    tracker.track(new SphereGeometry(1, 40, 24, Math.PI, Math.PI)),
    shaded(context, 'burnFront', [FACE_VERTEX, BACK], uniforms),
  );
  root.add(
    new Mesh(
      tracker.track(new CircleGeometry(1, 72)),
      shaded(context, 'firstColour', [FACE_VERTEX, FACE], uniforms),
    ),
    back,
  );
  const glow = new Mesh(
    tracker.track(new PlaneGeometry(HALO * 2, HALO * 2)),
    shaded(context, 'burnFront', [FACING_VERTEX, GLOW], uniforms, ADDED),
  );
  root.add(glow);
  root.scale.setScalar(STAR_RADIUS);
  root.rotation.set(...POSED);
  return {
    root,
    set({ share, changed, phase, tint }) {
      uniforms.uShare.value = share;
      uniforms.uChanged.value = changed;
      uniforms.uTime.value = phase;
      uniforms.uTint.value = tint;
      back.scale.setScalar(Math.max(share, 0.001));
      root.visible = share > 0;
    },
  };
}
