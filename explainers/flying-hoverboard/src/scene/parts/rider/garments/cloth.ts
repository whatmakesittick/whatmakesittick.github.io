import { Vector3 } from 'three';
import type { Figure } from '@core/figure';
import { along } from '@core/figure/body/hems';
import type { RestFrame } from '@core/figure/body/restFrame';
import { smoothstep } from '@core/math';
import { AXES, PREFIX } from '../stance/measure';
import { GLOVES, LIFT, SMOOTH, TAPER, TROUSERS } from './cut';
import { CHANNELS, OUTSIDE, jacketHemY, limbAzimuth, sharesAt, sideOf } from './fields';
import type { RiderFields } from './fields';

const COVER_ONSET = 0.25;
const HALF = 0.5;
const ARMPIT_DROP_M = 0.11;
const ARMPIT_IN_M = 0.02;
const CHANNEL = { jacket: 0, trousers: 1, gloves: 2 } as const;

export function cover(gap: number): number {
  return smoothstep(gap, -LIFT.edgeM * COVER_ONSET, LIFT.edgeM);
}

function taper(distance: number, reach: number, floor: number): number {
  return floor + (1 - floor) * smoothstep(distance, 0, reach);
}

function armpits(frame: RestFrame): Vector3[] {
  return (['right', 'left'] as const).map((side) => {
    const shoulder = frame.joint(`${PREFIX[side]}_uparm`);
    return shoulder.add(new Vector3(-Math.sign(shoulder.x) * ARMPIT_IN_M, -ARMPIT_DROP_M, 0));
  });
}

export interface ClothFields {
  readonly lift: Float32Array;
  readonly smooth: Float32Array;
}

export function clothFields(figure: Figure, frame: RestFrame, fields: RiderFields): ClothFields {
  const { garments, marks } = fields;
  const pits = armpits(frame);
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
    const armpit = taper(
      Math.min(...pits.map((pit) => point.distanceTo(pit))),
      TAPER.armpitReachM,
      TAPER.armpitFloor,
    );
    const knee = marks.knee[side];
    const behindKnee = smoothstep(limbAzimuth(point, knee, scratch), Math.PI / 2, Math.PI);
    const kneeTaper = taper(
      Math.abs(along(point, knee.origin, knee.axis, scratch)) / Math.max(behindKnee, 1e-3),
      TAPER.kneeReachM,
      TAPER.kneeFloor,
    );
    const jacketGap = garments[at + CHANNEL.jacket];
    const hemNear =
      1 - smoothstep(point.y - jacketHemY(point, marks.crotch), 0, LIFT.jacketHemReachM);
    const wrist = marks.wrist[side];
    const fromWrist = along(point, wrist.origin, wrist.axis, scratch);
    const sleeve =
      LIFT.sleeve -
      (LIFT.sleeve - LIFT.cuffSleeve) * smoothstep(fromWrist, -GLOVES.cuffM - 0.04, -GLOVES.cuffM);
    const jacketBase =
      share.arm > HALF
        ? sleeve
        : share.neck > HALF
          ? LIFT.collar
          : LIFT.jacket + LIFT.jacketHem * hemNear;
    const jacket = cover(jacketGap) * jacketBase * crotch * armpit;
    const trousersGap = garments[at + CHANNEL.trousers];
    const hem = 1 - smoothstep(-garments[at + 3], 0, LIFT.trouserHemReachM);
    const trousers =
      (trousersGap > OUTSIDE ? 1 : 0) *
      cover(Math.min(TROUSERS.waistY - point.y, LIFT.hemCarryM - garments[at + 3])) *
      (LIFT.trousers * crotch * kneeTaper + LIFT.trouserHem * hem);
    const gloveGap = garments[at + CHANNEL.gloves];
    const gauntlet = 1 - smoothstep(gloveGap, GLOVES.bandM, GLOVES.cuffM + GLOVES.bandM);
    const gloves = cover(gloveGap) * (LIFT.glove + (LIFT.cuff - LIFT.glove) * gauntlet);
    lift[v] = Math.max(jacket, trousers, gloves, LIFT.liner);
    const jacketSmooth =
      share.arm > HALF ? SMOOTH.sleeve : share.neck > HALF ? SMOOTH.collar : SMOOTH.jacket;
    smooth[v] =
      Math.max(cover(jacketGap) * jacketSmooth, cover(trousersGap) * SMOOTH.trousers) *
      (1 - cover(gloveGap + GLOVES.cuffM)) *
      (1 - share.head);
  }
  return { lift, smooth };
}
