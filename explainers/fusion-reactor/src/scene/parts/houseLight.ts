import { Color } from 'three';
import { lerp } from '@core/math';
import { HALL_LOOK } from './hall';

export interface HouseLight {
  readonly key: number;
  readonly fill: number;
  readonly rim: number;
  readonly environment: number;
}

const FULL: HouseLight = { key: 2.1, fill: 0.5, rim: 1.5, environment: 0.3 };
const DIMMED: HouseLight = { key: 0.3, fill: 0.1, rim: 0.85, environment: 0.12 };
const BACKDROP = { full: new Color(HALL_LOOK.background), dimmed: new Color('#090809') } as const;

export function houseLight(dim: number): HouseLight {
  return {
    key: lerp(FULL.key, DIMMED.key, dim),
    fill: lerp(FULL.fill, DIMMED.fill, dim),
    rim: lerp(FULL.rim, DIMMED.rim, dim),
    environment: lerp(FULL.environment, DIMMED.environment, dim),
  };
}

export function houseBackdrop(dim: number, out: Color): Color {
  return out.lerpColors(BACKDROP.full, BACKDROP.dimmed, dim);
}
