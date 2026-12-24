import { Group, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry } from 'three';
import { lerp } from '@core/math';
import { seededRandom } from '@core/random';
import { onSphere } from '../geometry/sphere';
import type { PartContext } from './context';
import { NOISE } from './glsl';
import { LAID_OVER, shaded } from './material';
import type { NightLight } from './night';

export interface Smoke {
  readonly root: Group;
  setAge(age: number | null): void;
}

const PUFFS = { full: 24, software: 9 } as const;

const PUFF_VERTEX = `
attribute vec4 puff;
uniform float uAge;
varying vec2 vSpot;
varying float vSeed, vDepth;
void main() {
  vSpot = position.xy;
  vSeed = puff.w;
  float grown = 1. - exp(-uAge * 1.5);
  vec3 middle = puff.xyz * (5. + 31. * grown) + vec3(uAge * 3.4, uAge * -.5, 0.);
  float size = (8. + 25. * grown) * (.7 + .6 * puff.w);
  vDepth = length(puff.xyz);
  vec4 seen = modelViewMatrix * vec4(middle, 1.);
  float c = cos(puff.w * 40.), s = sin(puff.w * 40.);
  seen.xy += mat2(c, s, -s, c) * position.xy * size;
  gl_Position = projectionMatrix * seen;
}
`;

const PUFF_FRAGMENT = `
uniform vec3 uGlow;
uniform float uAge;
varying vec2 vSpot;
varying float vSeed, vDepth;
${NOISE}
void main() {
  float d = length(vSpot);
  float body = cloud(vSpot * 1.9 + vSeed * 37. + uAge * .08);
  float thick = smoothstep(1., .15, d) * smoothstep(.28, .8, body);
  float veil = thick * .23 * smoothstep(0., .25, uAge) * exp(-uAge * .2);
  float grey = dot(uGlow, vec3(.33));
  vec3 tone = vec3(.1, .104, .12) + mix(vec3(grey), uGlow, .22) * .27 * (1.25 - vDepth * .5);
  gl_FragColor = vec4(tone * veil, veil);
}
`;

export function buildSmoke(context: PartContext, light: NightLight): Smoke {
  const { tracker, software } = context;
  const count = software ? PUFFS.software : PUFFS.full;
  const uAge = { value: 0 };
  const shape = tracker.track(new PlaneGeometry(2, 2));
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
    { uGlow: light.uGlow, uAge },
    LAID_OVER,
  );
  const cloud = tracker.track(new InstancedMesh(shape, material, count));
  for (let index = 0; index < count; index += 1) cloud.setMatrixAt(index, new Matrix4());
  cloud.frustumCulled = false;
  cloud.renderOrder = -1;
  const root = new Group();
  root.add(cloud);
  return {
    root,
    setAge(age) {
      root.visible = age !== null;
      uAge.value = age ?? 0;
    },
  };
}
