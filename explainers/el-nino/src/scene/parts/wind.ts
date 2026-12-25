import type { InstancedBufferAttribute } from 'three';
import { Color, Mesh, PlaneGeometry } from 'three';
import { clamp, lerp, smoothstep, wrapInto } from '@core/math';
import { seededRandom } from '@core/random';
import { HALF_WIDTH, lonToX, sampleAt, xToLon } from '../../model/scale';
import { BURST_HALF_WIDTH_DEG, BURST_PEAK_MS } from '../../model/waves';
import { AIR } from '../../theme';
import { LAYERS } from '../constants';
import type { DrawnOcean } from '../drawnOcean';
import { instancesOf } from '../geometry/attributes';
import { SEE_THROUGH, shaded } from './context';
import type { PartContext } from './context';
import { ARROW_GLSL, OCEAN_GLSL, SCREEN_GLSL } from './fields';

type WindPart = 'tradeWind' | 'windBurst';

interface WindPlan {
  readonly count: number;
  readonly low: number;
  readonly high: number;
  readonly near: number;
  readonly far: number;
  readonly width: number;
  readonly opacity: number;
}

const PLANS: Readonly<Record<WindPart, WindPlan>> = {
  tradeWind: { count: 62, low: 0.34, high: 1, near: -0.3, far: -5.4, width: 0.05, opacity: 0.85 },
  windBurst: { count: 24, low: 0.3, high: 1, near: -0.2, far: -4.2, width: 0.1, opacity: 1 },
};
const SEEDS: Readonly<Record<WindPart, number>> = { tradeWind: 12, windBurst: 34 };
const UNITS_PER_MS = 0.13;
const BURST_FULL = 0.5;
const BURST_CORE = 0.52;
const BURST_BIRTHS = 0.6;
const CALM_MS = 0.3;
const LIVES = { least: 0.16, perMs: 0.028 } as const;
const EDGE = HALF_WIDTH - 0.4;
const STEPS_ALONG = 18;

const VERTEX = /* glsl */ `
${OCEAN_GLSL}
${SCREEN_GLSL}
uniform vec3 uTrade;
uniform vec3 uWesterly;
uniform vec4 uPlan;
attribute vec4 aRibbon;
attribute float aLife;
varying vec2 vUv;
varying vec4 vColour;
void main() {
  float wind = airAt(aRibbon.x).g;
  float size = wind > 0. ? max(wind, uPlan.w) : abs(wind);
  float way = wind < 0. ? -1. : 1.;
  float along = position.x + .5;
  float reach = .3 + .19 * size;
  vec3 at = aRibbon.xyz;
  at.x += position.x * reach * way;
  at.y += levelAt(waterAt(at.x), at.z) + .035 * sin(at.x * 2.6 + aRibbon.w * 6.3 + uTime * way * -1.1);
  at.z += .05 * sin(at.x * 1.4 + aRibbon.w * 17.);
  vec4 world = modelMatrix * vec4(at, 1.);
  vec3 toward = normalize(cameraPosition - world.xyz);
  vec3 side = normalize(cross(vec3(way, 0., 0.), toward));
  float wide = max(uPlan.x * (.7 + .3 * clamp(size / 5., 0., 1.)), pixelAt(world.xyz) * 2.1);
  world.xyz += side * position.y * 2. * wide;
  vUv = vec2(along, position.y * 2.);
  float shown = smoothstep(.3, uPlan.w > 0. ? .9 : 1.5, uPlan.w > 0. ? wind : abs(wind)) * smoothstep(0., .22, aLife) * smoothstep(1., .72, aLife);
  shown *= mix(.62, 1., clamp(size / 5., 0., 1.)) * uPlan.y * uPlan.z * uFade;
  vColour = vec4(wind < 0. ? uTrade : uWesterly, shown);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
${OCEAN_GLSL}
${ARROW_GLSL}
varying vec2 vUv;
varying vec4 vColour;
void main() {
  float tail = mix(.02, 1., smoothstep(0., .85, vUv.x));
  float core = arrowAt(vec2(vUv.x * 1.03, vUv.y * 1.32), .8);
  float alpha = max(core, arrowAt(vUv, .8) * .55) * tail * vColour.a;
  if (alpha < .004) discard;
  gl_FragColor = vec4(dimmed(vColour.rgb * mix(.22, 1.12, core)), alpha);
  #include <colorspace_fragment>
}
`;

export interface Wind {
  readonly mesh: Mesh;
  set(ocean: DrawnOcean): void;
  update(deltaSeconds: number, ocean: DrawnOcean): void;
}

export function buildWind(context: PartContext, part: WindPart): Wind {
  const plan = PLANS[part];
  const { count, low, high, near, far } = plan;
  const random = seededRandom(SEEDS[part]);
  const isBurst = part === 'windBurst';
  const shares = Float32Array.from({ length: count }, (_, index) =>
    wrapInto((index + 0.5) / count + (random() - 0.5) / count, 1),
  );
  const ribbons = new Float32Array(count * 4);
  const lives = Float32Array.from({ length: count }, (_, index) =>
    context.stillness ? 0.5 : wrapInto(index * 0.618, 1),
  );
  shares.forEach((_, index) => {
    const height = lerp(low, high, random() ** 1.4);
    ribbons.set(
      [0, height, lerp(near, far, wrapInto(index * 0.618 + 0.1, 1)), random()],
      index * 4,
    );
  });
  const geometry = instancesOf(new PlaneGeometry(1, 1, STEPS_ALONG, 1), count, {
    aRibbon: [ribbons, 4],
    aLife: [lives, 1],
  });
  const placed = geometry.getAttribute('aRibbon') as InstancedBufferAttribute;
  const aged = geometry.getAttribute('aLife') as InstancedBufferAttribute;
  const strength = { value: { x: plan.width, y: plan.opacity, z: 1, w: 0 } };
  const material = shaded(
    context,
    part,
    {
      uTrade: { value: new Color(AIR.trade) },
      uWesterly: { value: new Color(AIR.westerly) },
      uPlan: strength,
    },
    { vertexShader: VERTEX, fragmentShader: FRAGMENT, ...SEE_THROUGH },
  );
  const mesh = new Mesh(context.tracker.track(geometry), material);
  mesh.name = part;
  mesh.frustumCulled = false;
  mesh.renderOrder = LAYERS.wind;
  const burstHalf = lonToX(BURST_HALF_WIDTH_DEG) - lonToX(0);
  const reach = isBurst ? burstHalf * BURST_CORE : EDGE;
  const middleOf = ({ burstE }: DrawnOcean) => (isBurst ? lonToX(burstE) : 0);
  const place = (ocean: DrawnOcean) => {
    const middle = middleOf(ocean);
    shares.forEach((share, index) => {
      placed.setX(index, clamp(middle + (share * 2 - 1) * reach, -EDGE, EDGE));
    });
    placed.needsUpdate = true;
  };
  return {
    mesh,
    set(ocean) {
      strength.value.z = isBurst ? smoothstep(ocean.burstStrength, 0, BURST_FULL) : 1;
      strength.value.w = isBurst ? ocean.burstStrength * BURST_PEAK_MS : 0;
      place(ocean);
    },
    update(deltaSeconds, ocean) {
      const middle = middleOf(ocean);
      shares.forEach((share, index) => {
        const wind = sampleAt(ocean.windMs, xToLon(middle + (share * 2 - 1) * reach));
        const drawn = wind > 0 ? Math.max(wind, strength.value.w) : wind;
        const life =
          aged.getX(index) + deltaSeconds * (LIVES.least + LIVES.perMs * Math.abs(drawn));
        const moved = share + (drawn * UNITS_PER_MS * deltaSeconds) / (2 * reach);
        const isOver = life >= 1 || (isBurst && wind < CALM_MS);
        shares[index] = isOver ? random() * (isBurst ? BURST_BIRTHS : 1) : clamp(moved, 0, 1);
        aged.setX(index, isOver ? 0 : life);
      });
      aged.needsUpdate = true;
      place(ocean);
    },
  };
}
