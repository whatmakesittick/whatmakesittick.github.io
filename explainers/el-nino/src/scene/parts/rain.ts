import { Color, Mesh, PlaneGeometry, Vector4 } from 'three';
import { seededRandom } from '@core/random';
import type { Random } from '@core/random';
import { glslFloat } from '@core/scene/shaderPatch';
import { BAY } from '../../model/layout';
import { rainAt } from '../../model/water';
import { xToLon } from '../../model/scale';
import { AIR } from '../../theme';
import { LAYERS, TOWERS } from '../constants';
import type { DrawnOcean } from '../drawnOcean';
import { instancesOf } from '../geometry/attributes';
import { FAIR_CLOUDS, LOCAL_CLOUDS, localRains } from './cloudHomes';
import type { CloudHome } from './cloudHomes';
import { SEE_THROUGH, shaded } from './context';
import type { PartContext } from './context';
import { NOISE_GLSL, OCEAN_GLSL, SCREEN_GLSL } from './fields';

const RAINS = TOWERS + LOCAL_CLOUDS;
const CURTAINS_EACH = 4;
const STREAKS = { full: 1500, software: 700 } as const;
const SEED = 41;

const VERTEX = /* glsl */ `
${OCEAN_GLSL}
${SCREEN_GLSL}
uniform vec4 uRains[${RAINS}];
uniform float uStrengths[${RAINS}];
attribute vec4 aDrop;
attribute vec2 aKind;
varying vec2 vUv;
varying vec4 vLook;
const float SLANT = .2;
void main() {
  int home = int(aKind.x + .5);
  vec4 rain = uRains[home];
  float strength = uStrengths[home];
  bool streak = aKind.y > .5;
  vec3 at = vec3(rain.x + aDrop.x * rain.w, 0., rain.z + aDrop.y * rain.w * .7);
  at.z = min(at.z, (at.x < ${glslFloat(BAY.west, 1)} ? 0. : ${glslFloat(BAY.south, 1)}) - .08);
  float ground = surfaceY(clamp(at.x, -12.2, 12.3), at.z);
  float top = rain.y + (streak ? .3 : .5);
  vec3 right = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0]));
  vUv = vec2(position.x * 2., position.y + .5);
  float height = top - ground;
  float reach = .5 * rain.w * aDrop.w;
  if (streak) {
    float fall = fract(aDrop.z + uTime * (.75 + .5 * aDrop.w));
    float tall = .3 + .22 * aDrop.w;
    at.y = mix(top, ground, fall) + (position.y - .5) * tall;
    reach = max(.0045, pixelAt((modelMatrix * vec4(at, 1.)).xyz) * .5);
    vLook = vec4(step(aDrop.w * .9 + .1 * aDrop.z, strength), 1., 0., aDrop.z);
  } else {
    at.y = ground + vUv.y * height;
    vLook = vec4(strength, 0., aDrop.z, height);
  }
  at.x += (at.y - ground) * SLANT;
  at += right * position.x * 2. * reach;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.);
}
`;

const FRAGMENT = /* glsl */ `
${OCEAN_GLSL}
${NOISE_GLSL}
uniform vec3 uColour;
varying vec2 vUv;
varying vec4 vLook;
void main() {
  float alpha;
  float pale = 1.;
  if (vLook.y > .5) {
    alpha = vLook.x * smoothstep(0., .3, vUv.y) * smoothstep(1., .5, vUv.y) * .62;
  } else {
    float across = vUv.x * 7. + vLook.z * 40.;
    float shafts = noise2(vec2(across, vUv.y * .7 + uTime * .5));
    float threads = noise2(vec2(across * 9., vUv.y * 1.1 + uTime * 1.6));
    float sides = 1. - smoothstep(.25, 1., abs(vUv.x) + (shafts - .5) * .5);
    float veil = .3 + smoothstep(.2, .8, shafts) * .45 + smoothstep(.45, .85, threads) * .3;
    alpha = vLook.x * sides * veil * smoothstep(1., .8, vUv.y) * mix(.62, .95, vUv.y);
    float mist = exp(-vUv.y * vLook.w / .07) * (1. - smoothstep(.5, 1., abs(vUv.x)));
    alpha = max(alpha, mist * .34 * vLook.x);
    pale = mix(.5, .95, max(mist, smoothstep(.45, .85, threads) * .6));
  }
  alpha *= uFade;
  if (alpha < .004) discard;
  gl_FragColor = vec4(dimmed(uColour * pale), alpha);
  #include <colorspace_fragment>
}
`;

export interface Rain {
  readonly mesh: Mesh;
  set(homes: readonly CloudHome[], ocean: DrawnOcean): void;
}

function curtains(random: Random): number[][] {
  return Array.from({ length: RAINS * CURTAINS_EACH }, (_, index) => {
    const place = (index % CURTAINS_EACH) - (CURTAINS_EACH - 1) / 2;
    return [
      place * 0.42,
      0.55 - 0.8 * random(),
      random(),
      1 + 0.5 * random(),
      Math.floor(index / CURTAINS_EACH),
      0,
    ];
  });
}

function streaks(count: number, random: Random): number[][] {
  return Array.from({ length: count }, (_, index) => {
    const turn = random() * Math.PI * 2;
    const reach = Math.sqrt(random()) * 0.92;
    return [Math.cos(turn) * reach, Math.sin(turn) * reach, random(), random(), index % RAINS, 1];
  });
}

export function buildRain(context: PartContext): Rain {
  const random = seededRandom(SEED);
  const drops = [
    ...curtains(random),
    ...streaks(STREAKS[context.software ? 'software' : 'full'], random),
  ];
  const geometry = instancesOf(new PlaneGeometry(1, 1), drops.length, {
    aDrop: [drops.flatMap((drop) => drop.slice(0, 4)), 4],
    aKind: [drops.flatMap((drop) => drop.slice(4)), 2],
  });
  const rains = Array.from({ length: RAINS }, () => new Vector4());
  const strengths = new Float32Array(RAINS);
  const material = shaded(
    context,
    'stormClouds',
    {
      uColour: { value: new Color(AIR.rain) },
      uRains: { value: rains },
      uStrengths: { value: strengths },
    },
    { vertexShader: VERTEX, fragmentShader: FRAGMENT, ...SEE_THROUGH },
  );
  const mesh = new Mesh(context.tracker.track(geometry), material);
  mesh.name = 'rain';
  mesh.frustumCulled = false;
  mesh.renderOrder = LAYERS.rainBehind;
  return {
    mesh,
    set(homes, ocean) {
      const { stormsE, stormsHalfWidth } = ocean;
      const local = localRains(ocean);
      rains.forEach((rain, index) => {
        const isTower = index < TOWERS;
        const { x, y, z, foot } = homes[isTower ? index : index + FAIR_CLOUDS];
        rain.set(x, y, z, foot);
        strengths[index] = isTower
          ? 0.35 + 0.65 * rainAt(xToLon(x), stormsE, stormsHalfWidth)
          : local[index - TOWERS];
      });
    },
  };
}
