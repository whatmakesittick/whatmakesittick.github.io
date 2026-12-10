import { Vector3 } from 'three';
import { lerp } from '@core/math';
import { DRIP_GEOMETRY } from '../../../model/layout';
import { HEATER_LEG } from './profiles';
import type { SectionFrame } from './sweeps';

const { centreX, arcRadius } = DRIP_GEOMETRY.heater;
const ARC = Math.PI * arcRadius;

export const HEATER_LENGTH = 2 * HEATER_LEG + ARC;
export const HEATER_VISIBLE = HEATER_LEG + ARC / 2;

export function heaterFrame(along: number): SectionFrame {
  if (along <= HEATER_LEG) {
    return {
      point: new Vector3(centreX - HEATER_LEG + along, 0, -arcRadius),
      out: new Vector3(0, 0, -1),
      along,
    };
  }
  if (along >= HEATER_LEG + ARC) {
    return {
      point: new Vector3(centreX - (along - HEATER_LEG - ARC), 0, arcRadius),
      out: new Vector3(0, 0, 1),
      along,
    };
  }
  const angle = (along - HEATER_LEG) / arcRadius - Math.PI / 2;
  const out = new Vector3(Math.cos(angle), 0, Math.sin(angle));
  return { point: new Vector3(centreX, 0, 0).addScaledVector(out, arcRadius), out, along };
}

export function heaterFrames(from: number, to: number, steps: number): SectionFrame[] {
  return Array.from({ length: steps + 1 }, (_, step) => heaterFrame(lerp(from, to, step / steps)));
}
