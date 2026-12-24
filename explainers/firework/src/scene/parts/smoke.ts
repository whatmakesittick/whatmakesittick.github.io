import { Group, InstancedBufferAttribute, PlaneGeometry } from 'three';
import { lerp, smoothstep } from '@core/math';
import { seededRandom } from '@core/random';
import { FLASH } from '../../model/phases';
import { onSphere } from '../geometry/sphere';
import type { PartContext } from './context';
import { crowd } from './crowd';
import { NOISE } from './glsl';
import { LAID_OVER, shaded } from './material';
import type { NightLight } from './night';

export interface Smoke {
  readonly root: Group;
  set(age: number | null, amount: number, phase: number): void;
}

const PUFFS = { full: 24, software: 9 } as const;

const PUFF_VERTEX = `
attribute vec4 puff;
uniform float uAge;
varying vec2 vSpot;
varying float vSeed, vNear;
void main() {
  vSpot = position.xy;
  vSeed = puff.w;
  float grown = 1. - exp(-uAge * 1.5);
  vec3 middle = puff.xyz * (5. + 31. * grown) + vec3(uAge * 3.4, uAge * -.5, 0.);
  float size = (8. + 25. * grown) * (.7 + .6 * puff.w);
  vNear = length(puff.xyz) + .3 * puff.y;
  vec4 seen = modelViewMatrix * vec4(middle, 1.);
  seen.xy += position.xy * size;
  gl_Position = projectionMatrix * seen;
}
`;

const PUFF_FRAGMENT = `
uniform vec3 uGlow;
uniform float uAge, uAmount;
varying vec2 vSpot;
varying float vSeed, vNear;
${NOISE}
void main() {
  float d = length(vSpot);
  float body = cloud(vSpot * 1.9 + vSeed * 37. + vec2(uAge * .22, uAge * -.13));
  float thick = smoothstep(1., .15, d) * smoothstep(.28, .8, body);
  float veil = thick * .3 * uAmount * mix(.8, 1., smoothstep(0., .25, uAge)) * exp(-uAge * .12);
  vec3 lit = mix(vec3(dot(uGlow, vec3(.33))), uGlow, .6) * (.3 + .42 * vNear * (.4 + body));
  gl_FragColor = vec4((vec3(.1, .092, .1) + lit) * veil, veil);
}
`;

export function buildSmoke(context: PartContext, light: NightLight): Smoke {
  const count = context.software ? PUFFS.software : PUFFS.full;
  const uAge = { value: 0 };
  const uAmount = { value: 1 };
  const shape = new PlaneGeometry(2, 2);
  const random = seededRandom(61);
  const puffs = Array.from({ length: count }, () => {
    const place = onSphere(random).multiplyScalar(lerp(0.25, 1, random()));
    return [...place.toArray(), random()];
  }).flat();
  shape.setAttribute('puff', new InstancedBufferAttribute(new Float32Array(puffs), 4));
  const material = shaded(
    context,
    'backdrop',
    [PUFF_VERTEX, PUFF_FRAGMENT],
    { uGlow: light.uGlow, uAge, uAmount },
    LAID_OVER,
  );
  const cloud = crowd(context, shape, material, count);
  cloud.renderOrder = -1;
  const root = new Group();
  root.add(cloud);
  return {
    root,
    set(age, amount, phase) {
      root.visible = age !== null;
      uAge.value = age ?? 0;
      uAmount.value = amount * smoothstep(phase, FLASH.from, FLASH.peak);
    },
  };
}
