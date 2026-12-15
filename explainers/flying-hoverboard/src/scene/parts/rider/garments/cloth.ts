import { Vector3 } from 'three';
import type { Figure } from '@core/figure';
import { along } from '@core/figure/body/hems';
import { smoothstep } from '@core/math';
import { AXES } from '../stance/measure';
import { GLOVES, LIFT, SMOOTH, TAPER, TROUSERS } from './cut';
import { CHANNELS, HALF, OUTSIDE, limbAzimuth, sharesAt, shinReach, sideOf } from './fields';
import type { RiderFields } from './fields';

const COVER_ONSET = 0.25;
const CHANNEL = { trousers: 1, gloves: 2 } as const;

export function cover(gap: number): number {
  return smoothstep(gap, -LIFT.edgeM * COVER_ONSET, LIFT.edgeM);
}

function taper(distance: number, reach: number, floor: number): number {
  return floor + (1 - floor) * smoothstep(distance, 0, reach);
}

export interface ClothFields {
  readonly lift: Float32Array;
  readonly smooth: Float32Array;
}

export function clothFields(figure: Figure, fields: RiderFields): ClothFields {
  const { garments, marks } = fields;
  const lift = new Float32Array(figure.vertexCount);
  const smooth = new Float32Array(figure.vertexCount);
  const point = new Vector3();
  const scratch = new Vector3();
  for (let v = 0; v < figure.vertexCount; v++) {
    point.fromArray(figure.positions, v * AXES);
    const share = sharesAt(fields, v);
    const at = v * CHANNELS;
    const side = sideOf(point);
    const crotch = taper(point.distanceTo(marks.crotch), TAPER.crotchReachM, TAPER.crotchFloor);
    const knee = marks.knee[side];
    const behindKnee = smoothstep(limbAzimuth(point, knee, scratch), Math.PI / 2, Math.PI);
    const kneeTaper = taper(
      Math.abs(along(point, knee.origin, knee.axis, scratch)) / Math.max(behindKnee, 1e-3),
      TAPER.kneeReachM,
      TAPER.kneeFloor,
    );
    const cut = share.leg > HALF ? -shinReach(point, marks, scratch) : OUTSIDE;
    const trousersGap = garments[at + CHANNEL.trousers];
    const hem = 1 - smoothstep(-cut, 0, LIFT.trouserHemReachM);
    const trousers =
      (trousersGap > OUTSIDE ? 1 : 0) *
      cover(Math.min(TROUSERS.waistY - point.y, LIFT.hemCarryM - cut)) *
      (LIFT.trousers * crotch * kneeTaper + LIFT.trouserHem * hem);
    const gloveGap = garments[at + CHANNEL.gloves];
    const gauntlet = 1 - smoothstep(gloveGap, GLOVES.bandM, GLOVES.cuffM + GLOVES.bandM);
    const gloves = cover(gloveGap) * (LIFT.glove + (LIFT.cuff - LIFT.glove) * gauntlet);
    lift[v] = Math.max(trousers, gloves, LIFT.liner);
    smooth[v] =
      cover(trousersGap) *
      SMOOTH.trousers *
      (1 - cover(gloveGap + GLOVES.cuffM)) *
      (1 - share.head);
  }
  return { lift, smooth };
}
