import {
  BackSide,
  CylinderGeometry,
  Mesh,
  Points,
  Quaternion,
  SphereGeometry,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import type { Group } from 'three';
import { FULL_TURN, lerp } from '@core/math';
import { seededRandom } from '@core/random';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { Shadow } from '../../../ids';
import { MOON_RADIUS, coneRadius } from '../../../model';
import type { ConeId } from '../../../model';
import { AIR, LAYERS } from '../constants';
import { COVERING, GLOWING, level, shaded, unpicked } from '../context';
import type { SpaceContext, Uniforms } from '../context';
import { AIR_FRAGMENT, AIR_VERTEX } from '../shaders/air';
import { CONE_FRAGMENT, CONE_VERTEX } from '../shaders/cones';
import { STARS_FRAGMENT, STARS_VERTEX } from '../shaders/stars';
import { geometryOf } from './strip';

const SHELL_SEGMENTS = [64, 40] as const;
const STARS = { count: 4200, seed: 1919, inTheBand: 0.45, spread: 0.16 } as const;
const BAND = new Vector3(0.42, 0.74, -0.52).normalize();
const DUST_TRAITS = [
  'behind',
  'ahead',
  'width',
  'light',
  'fade',
  'warm',
  'sheet',
  'deep',
  'night',
] as const;
export type Dust = Readonly<Record<(typeof DUST_TRAITS)[number], number>>;
export const DUST = {
  near: {
    behind: 1.8,
    ahead: 3,
    width: 1.27,
    light: 0.03,
    fade: 3.4,
    warm: 1,
    sheet: 0.35,
    deep: 1,
    night: 0,
  },
  far: {
    behind: 24,
    ahead: 26,
    width: 17,
    light: 0.024,
    fade: 22,
    warm: 0.25,
    sheet: 0.05,
    deep: 5,
    night: 1,
  },
  months: {
    behind: 24,
    ahead: 26,
    width: 7,
    light: 0.014,
    fade: 19,
    warm: 0.12,
    sheet: 0.35,
    deep: 1,
    night: 0,
  },
} as const satisfies Record<string, Dust>;

export function dustBetween(apart: number): Dust {
  const { near, far } = DUST;
  const traits = DUST_TRAITS.map((trait) => [trait, lerp(near[trait], far[trait], apart)] as const);
  return Object.fromEntries(traits) as Record<(typeof DUST_TRAITS)[number], number>;
}
const CONE = { sides: 28, steps: { full: 14, small: 10, software: 7 } } as const;

export function buildAir(context: SpaceContext, stage: Group): { value: Vector3 } {
  const uPole = { value: new Vector3() };
  const material = shaded(
    context,
    UNDIMMED_GROUP,
    { uPole },
    { vertexShader: AIR_VERTEX, fragmentShader: AIR_FRAGMENT, side: BackSide, ...GLOWING },
  );
  const geometry = context.tracker.track(new SphereGeometry(AIR.shell, ...SHELL_SEGMENTS));
  const mesh = unpicked(new Mesh(geometry, material), LAYERS.air);
  mesh.name = 'air';
  stage.add(mesh);
  return uPole;
}

export interface Cones {
  readonly shade: Pick<Uniforms, 'uMoon' | 'uSpread' | 'uDeep'>;
  draw(shadow: Omit<Shadow, 'd' | 'mu'>, moon: Vector3, ground: number, dust: Dust): void;
}

export function buildCones(context: SpaceContext, stage: Group): Cones {
  const uniforms = {
    uMoon: { value: new Vector3() },
    uSpread: { value: new Vector2() },
    uDeep: level(1),
    uNight: level(),
    uDust: { value: new Vector4() },
    uFade: level(),
    uWarm: level(),
    uSheet: level(),
  };
  const geometry = new CylinderGeometry(1, 1, 1, CONE.sides);
  geometry.rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const { full, small, software } = CONE.steps;
  const steps = context.small ? small : full;
  const material = shaded(context, UNDIMMED_GROUP, uniforms, {
    vertexShader: CONE_VERTEX,
    fragmentShader: CONE_FRAGMENT,
    defines: { STEPS: context.software ? software : steps },
    ...COVERING,
    side: BackSide,
    depthTest: false,
  });
  const mesh = unpicked(new Mesh(context.tracker.track(geometry), material), LAYERS.cones);
  mesh.name = 'cones';
  stage.add(mesh);
  const { uMoon, uSpread, uDeep } = uniforms;
  return {
    shade: { uMoon, uSpread, uDeep },
    draw(shadow, moon, ground, { behind, ahead, width, light, fade, warm, sheet, deep, night }) {
      uniforms.uMoon.value.copy(moon);
      uniforms.uDust.value.set(-behind, moon.z + ahead, width, light);
      uniforms.uFade.value = fade;
      uniforms.uWarm.value = warm;
      uniforms.uSheet.value = sheet;
      uDeep.value = deep;
      uniforms.uNight.value = night;
      const spread = (cone: ConeId) =>
        (coneRadius(shadow as Shadow, cone, ground) - MOON_RADIUS) / (moon.z - ground);
      uniforms.uSpread.value.set(spread('pale'), spread('dark'));
    },
  };
}

export function buildStars(context: SpaceContext, root: Group): Points {
  const random = seededRandom(STARS.seed);
  const [places, bright]: [number[], number[]] = [[], []];
  const tilt = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), BAND);
  const place = new Vector3();
  for (let star = 0; star < STARS.count; star += 1) {
    const turn = random() * FULL_TURN;
    const inTheBand = random() < STARS.inTheBand;
    const spread = STARS.spread * (random() + random() + random() - 1.5);
    const rise = inTheBand ? spread : 2 * random() - 1;
    const wide = Math.sqrt(1 - rise * rise);
    place.set(wide * Math.cos(turn), rise, wide * Math.sin(turn)).applyQuaternion(tilt);
    places.push(...place);
    bright.push(random() ** (inTheBand ? 11 : 6), random());
  }
  const geometry = geometryOf({ position: [3, places], aBright: [2, bright] }, []);
  geometry.setIndex(null);
  const uDots = level(1);
  const material = shaded(
    context,
    UNDIMMED_GROUP,
    { uDots },
    { vertexShader: STARS_VERTEX, fragmentShader: STARS_FRAGMENT, ...GLOWING },
  );
  const points = unpicked(new Points(context.tracker.track(geometry), material), LAYERS.stars);
  points.name = 'stars';
  points.onBeforeRender = (renderer) => {
    uDots.value = renderer.getPixelRatio();
  };
  root.add(points);
  return points;
}
