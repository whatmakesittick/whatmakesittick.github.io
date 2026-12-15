import type { Figure } from '@core/figure';
import { smoothstep } from '@core/math';
import { GLOVES, LIFT } from './cut';
import { CHANNELS } from './fields';
import type { RiderFields } from './fields';

const COVER_ONSET = 0.25;
const GLOVE_CHANNEL = 2;

function cover(gap: number): number {
  return smoothstep(gap, -LIFT.edgeM * COVER_ONSET, LIFT.edgeM);
}

export function clothLift(figure: Figure, fields: RiderFields): Float32Array {
  const lift = new Float32Array(figure.vertexCount);
  for (let v = 0; v < figure.vertexCount; v++) {
    const gloveGap = fields.garments[v * CHANNELS + GLOVE_CHANNEL];
    const gauntlet = 1 - smoothstep(gloveGap, GLOVES.bandM, GLOVES.cuffM + GLOVES.bandM);
    const gloves = cover(gloveGap) * (LIFT.glove + (LIFT.cuff - LIFT.glove) * gauntlet);
    lift[v] = Math.max(gloves, LIFT.liner);
  }
  return lift;
}
