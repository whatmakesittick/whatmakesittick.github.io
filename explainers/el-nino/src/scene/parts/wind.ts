import type { InstancedBufferAttribute } from 'three';
import { Color, Group, Mesh, PlaneGeometry } from 'three';
import { clamp, lerp, smoothstep, wrapInto } from '@core/math';
import { seededRandom } from '@core/random';
import type { Random } from '@core/random';
import { BAY } from '../../model/layout';
import { HALF_WIDTH, lonToX, sampleAt, xToLon } from '../../model/scale';
import { BURST_HALF_WIDTH_DEG, BURST_PEAK_MS } from '../../model/waves';
import { AIR } from '../../theme';
import { LAYERS } from '../constants';
import type { DrawnOcean } from '../drawnOcean';
import { instancesOf } from '../geometry/attributes';
import { SEE_THROUGH, shaded, spotlightOn } from './context';
import type { PartContext } from './context';
import { RIBBON_FRAGMENT, RIBBON_VERTEX } from './windLook';

type WindPart = 'tradeWind' | 'windBurst';

interface WindPlan {
  readonly count: number;
  readonly low: number;
  readonly high: number;
  readonly near: number;
  readonly far: number;
  readonly width: number;
  readonly longest: number;
  readonly unitsPerMs: number;
  readonly ages: readonly [least: number, perMs: number];
  readonly hot: string;
}

interface Ribbon {
  readonly low: number;
  readonly span: number;
  share: number;
}

const PLANS: Readonly<Record<WindPart, WindPlan>> = {
  tradeWind: {
    count: 46,
    low: 0.32,
    high: 1.55,
    near: -0.35,
    far: -5.6,
    width: 0.13,
    longest: 9,
    unitsPerMs: 0.2,
    ages: [0.15, 0.03],
    hot: '#ffffff',
  },
  windBurst: {
    count: 20,
    low: 0.3,
    high: 1.75,
    near: -0.2,
    far: -3.6,
    width: 0.25,
    longest: 2.6,
    unitsPerMs: 0.22,
    ages: [0.45, 0.04],
    hot: '#ffd98a',
  },
};
const WESTERLY = '#ff7d12';
const BAY_LANE = { every: 7, west: BAY.west + 0.7, east: 12.1, near: 3.9, far: 0.5, longest: 1.7 };
const SEEDS: Readonly<Record<WindPart, number>> = { tradeWind: 12, windBurst: 34 };
const BURST_FULL = 0.16;
const BURST_CORE = 0.95;
const BURST_BIRTHS = 0.55;
export const CALM_MS = 0.3;
const EDGE = HALF_WIDTH - 0.4;
const STEPS_ALONG = 26;
const GOLDEN = 0.618;

export interface Wind {
  readonly root: Group;
  readonly mesh: Mesh;
  set(ocean: DrawnOcean): void;
  update(deltaSeconds: number, ocean: DrawnOcean): void;
}

function isOverBay(part: WindPart, index: number): boolean {
  return part === 'tradeWind' && index % BAY_LANE.every === BAY_LANE.every - 1;
}

function ribbonsOf(part: WindPart, random: Random): Ribbon[] {
  const { count } = PLANS[part];
  return Array.from({ length: count }, (_, index) => {
    const share = wrapInto((index + 0.5) / count + (random() - 0.5) / count, 1);
    if (isOverBay(part, index)) {
      return { low: BAY_LANE.west, span: BAY_LANE.east - BAY_LANE.west, share };
    }
    return { low: -EDGE, span: 2 * EDGE, share };
  });
}

function placesOf(part: WindPart, random: Random): number[] {
  const { count, low, high, near, far } = PLANS[part];
  return Array.from({ length: count }, (_, index) => {
    const across = wrapInto(index * GOLDEN + 0.1, 1);
    const z = isOverBay(part, index)
      ? lerp(BAY_LANE.far, BAY_LANE.near, across)
      : lerp(near, far, across ** 1.25);
    return [0, lerp(low, high, random() ** 1.4), z, random()];
  }).flat();
}

function lanesOf(part: WindPart): number[] {
  const { count, longest } = PLANS[part];
  return Array.from({ length: count }, (_, index) => [
    isOverBay(part, index) ? BAY_LANE.longest : longest,
    wrapInto(index * GOLDEN * GOLDEN + 0.05, 1),
  ]).flat();
}

export function buildWind(context: PartContext, part: WindPart): Wind {
  const plan = PLANS[part];
  const [least, perMs] = plan.ages;
  const random = seededRandom(SEEDS[part]);
  const isBurst = part === 'windBurst';
  const ribbons = ribbonsOf(part, random);
  const lives = ribbons.map((_, index) => (context.stillness ? 0.5 : wrapInto(index * GOLDEN, 1)));
  const geometry = instancesOf(new PlaneGeometry(1, 1, STEPS_ALONG, 1), plan.count, {
    aRibbon: [placesOf(part, random), 4],
    aLane: [lanesOf(part), 2],
    aLife: [lives, 1],
  });
  context.tracker.track(geometry);
  const placed = geometry.getAttribute('aRibbon') as InstancedBufferAttribute;
  const aged = geometry.getAttribute('aLife') as InstancedBufferAttribute;
  const strength = { value: { x: plan.width, y: 1, z: 1, w: 0 } };
  const spot = { value: 0 };
  const layer = (name: string, isShadow: boolean) => {
    const material = shaded(
      context,
      part,
      {
        uTrade: { value: new Color(AIR.trade) },
        uWesterly: { value: new Color(WESTERLY) },
        uHot: { value: new Color(plan.hot) },
        uPlan: strength,
        uSpot: spot,
        uShadow: { value: Number(isShadow) },
        uGale: { value: Number(isBurst) },
      },
      { vertexShader: RIBBON_VERTEX, fragmentShader: RIBBON_FRAGMENT, ...SEE_THROUGH },
    );
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.renderOrder = isShadow ? LAYERS.shadows : LAYERS.wind;
    mesh.onBeforeRender = () => {
      spot.value = spotlightOn(context, part);
    };
    return mesh;
  };
  const mesh = layer(part, false);
  const root = new Group();
  root.add(layer(`${part}Shadow`, true), mesh);
  const burstHalf = lonToX(BURST_HALF_WIDTH_DEG) - lonToX(0);
  const reach = burstHalf * BURST_CORE;
  const lowOf = ({ low }: Ribbon, { burstE }: DrawnOcean) =>
    isBurst ? lonToX(burstE) - reach : low;
  const spanOf = ({ span }: Ribbon) => (isBurst ? 2 * reach : span);
  const xOf = (ribbon: Ribbon, ocean: DrawnOcean) =>
    clamp(lowOf(ribbon, ocean) + ribbon.share * spanOf(ribbon), -EDGE, BAY_LANE.east);
  const place = (ocean: DrawnOcean) => {
    ribbons.forEach((ribbon, index) => placed.setX(index, xOf(ribbon, ocean)));
    placed.needsUpdate = true;
  };
  return {
    root,
    mesh,
    set(ocean) {
      strength.value.z = isBurst ? smoothstep(ocean.burstStrength, 0, BURST_FULL) : 1;
      strength.value.w = isBurst ? ocean.burstStrength * BURST_PEAK_MS : 0;
      place(ocean);
    },
    update(deltaSeconds, ocean) {
      ribbons.forEach((ribbon, index) => {
        const wind = sampleAt(ocean.windMs, xToLon(xOf(ribbon, ocean)));
        const drawn = isBurst ? Math.max(wind, strength.value.w) : wind;
        const life = aged.getX(index) + deltaSeconds * (least + perMs * Math.abs(drawn));
        const isOver = life >= 1;
        ribbon.share = isOver
          ? random() * (isBurst ? BURST_BIRTHS : 1)
          : clamp(ribbon.share + (drawn * plan.unitsPerMs * deltaSeconds) / spanOf(ribbon), 0, 1);
        aged.setX(index, isOver ? 0 : life);
      });
      aged.needsUpdate = true;
      place(ocean);
    },
  };
}
