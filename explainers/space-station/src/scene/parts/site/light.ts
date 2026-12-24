import { Matrix4, Vector3 } from 'three';
import { clamp, lerp, toRadians } from '@core/math';
import type { RunReading } from '../../../ids';
import { BODY } from '../repair/suit/figure';
import type { SpaceUniforms } from '../space';
import { lampsOf, setLamp } from './lamps';
import type { Performer } from './moment';
import { BAY_IN_SCENE } from './place';

const PORT_RADIATOR_GLOW = { cold: 0.2, usual: 0.77 } as const;
const COOLED = 0.5;
const WARMEST = 1.15;

export const heatShare = (glow: number): number =>
  lerp(
    COOLED,
    1,
    clamp(
      (glow - PORT_RADIATOR_GLOW.cold) / (PORT_RADIATOR_GLOW.usual - PORT_RADIATOR_GLOW.cold),
      0,
      WARMEST,
    ),
  );

const BREATH = 0.12;
const LAG = 40;

export const tankFill = (angle: number): number => 1 + BREATH * Math.cos(toRadians(angle - LAG));

const POWER = { helmet: 3.4, flood: 9, boom: 11 } as const;
const BY_DAY = 0.6;
const DAWN_EXPOSURE = 1.48;

export const lampPower = ({ sunlight, dawn }: RunReading['orbit']): number =>
  lerp(1, BY_DAY, sunlight) / (1 + DAWN_EXPOSURE * dawn);

const HELMET = {
  at: new Vector3(0, BODY.helmet.y + 0.16, BODY.helmet.z + 0.17),
  aim: new Vector3(0, BODY.helmet.y - 0.4, BODY.helmet.z + 0.95),
  halfAngle: 0.85,
};
const FLOOD = {
  at: new Vector3(-0.1, 2.9, 1.9),
  aim: new Vector3(0.35, 0.5, -0.1),
  halfAngle: 0.75,
};
const BOOM = {
  at: new Vector3(-2.6, 2.6, -1.5),
  aim: new Vector3(-0.1, 0.9, 0.1),
  halfAngle: 0.7,
};

export interface SiteLight {
  update(orbit: RunReading['orbit'], walkers: readonly Performer[], presence: number): void;
}

const headOf = ({ frame, pose: { waist, lean, twist } }: Performer): Matrix4 =>
  BAY_IN_SCENE.clone()
    .multiply(frame)
    .multiply(new Matrix4().makeTranslation(...waist))
    .multiply(new Matrix4().makeRotationY(twist))
    .multiply(new Matrix4().makeRotationX(lean));

export function createSiteLight(space: SpaceUniforms): SiteLight {
  const lamps = lampsOf(space);
  return {
    update(orbit, walkers, presence) {
      const power = lampPower(orbit);
      setLamp(lamps, 0, { ...FLOOD, power: POWER.flood * power }, BAY_IN_SCENE);
      setLamp(lamps, 1, { ...BOOM, power: POWER.boom * power }, BAY_IN_SCENE);
      walkers.forEach((walker, i) =>
        setLamp(
          lamps,
          2 + i,
          { ...HELMET, power: POWER.helmet * power * presence },
          headOf(walker),
        ),
      );
    },
  };
}
