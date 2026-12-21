import { clamp, toRadians } from '@core/math';
import type { GaitId, Point } from '../../ids';
import { FOOT } from '../skeleton';
import type { FootPose } from './legs';
import { SHIN_M, THIGH_M } from './limbs';

const TOE_MAX_RAD = toRadians(50);
const HINGE_ABOVE_SOLE_M = FOOT.toeHingeY - FOOT.soleY;
const HEEL_TO_ANKLE: Point = [0, -FOOT.soleY, -FOOT.heelZ];
const HINGE_TO_ANKLE: Point = [0, -FOOT.toeHingeY, -FOOT.toeHingeZ];

function pivoted(pivot: Point, offset: Point, pitch: number): Point {
  const cos = Math.cos(pitch);
  const sin = Math.sin(pitch);
  return [
    pivot[0] + offset[0],
    pivot[1] + offset[1] * cos + offset[2] * sin,
    pivot[2] - offset[1] * sin + offset[2] * cos,
  ];
}

export function rolledFoot([x, y, z]: Point, wanted: number): FootPose {
  const pitch = Math.max(wanted, -TOE_MAX_RAD);
  if (pitch >= 0) {
    const heel: Point = [x, y + FOOT.soleY, z + FOOT.heelZ];
    return { ankle: pivoted(heel, HEEL_TO_ANKLE, pitch), pitch, toe: 0 };
  }
  const hinge: Point = [x, y + FOOT.soleY + HINGE_ABOVE_SOLE_M, z + FOOT.toeHingeZ];
  return {
    ankle: pivoted(hinge, HINGE_TO_ANKLE, pitch),
    pitch,
    toe: clamp(-pitch, 0, TOE_MAX_RAD),
  };
}

export function rolledAnkleAhead(pitch: number): number {
  const { ankle } = rolledFoot([0, -FOOT.soleY, 0], pitch);
  return ankle[2];
}

const REACH_ROUNDS = 16;
const ANKLE_ROOM_RAD: Readonly<Record<GaitId, number>> = {
  gen2: toRadians(31),
  flat: toRadians(39.5),
};
const KNEE_FLOOR_RAD = toRadians(15);
const ROOM_BLEND_RAD: Readonly<Record<GaitId, number>> = { gen2: toRadians(8), flat: 0 };
const LEG_SPAN_M = Math.sqrt(
  THIGH_M ** 2 + SHIN_M ** 2 + 2 * THIGH_M * SHIN_M * Math.cos(KNEE_FLOOR_RAD),
);

function fits(hip: Point, foot: FootPose, gait: GaitId): boolean {
  const ahead = hip[2] - foot.ankle[2];
  const high = hip[1] - foot.ankle[1];
  const span = Math.hypot(hip[0] - foot.ankle[0], ahead, high);
  if (span > LEG_SPAN_M) return false;
  const cosine = (SHIN_M ** 2 + span ** 2 - THIGH_M ** 2) / (2 * SHIN_M * span);
  const shinTilt = Math.atan2(ahead, high) + Math.acos(clamp(cosine, -1, 1));
  return shinTilt + foot.pitch <= ANKLE_ROOM_RAD[gait];
}

export function reachingFoot(flatAnkle: Point, pitch: number, hip: Point, gait: GaitId): FootPose {
  const wanted = rolledFoot(flatAnkle, pitch);
  if (pitch > 0 || fits(hip, wanted, gait)) return wanted;
  let low = -TOE_MAX_RAD;
  let high = Math.min(pitch, 0);
  for (let round = 0; round < REACH_ROUNDS; round += 1) {
    const middle = (low + high) / 2;
    if (fits(hip, rolledFoot(flatAnkle, middle), gait)) low = middle;
    else high = middle;
  }
  return rolledFoot(flatAnkle, low);
}

export function ankleRoomPitch(hip: Point, foot: FootPose, gait: GaitId): number {
  const ahead = hip[2] - foot.ankle[2];
  const high = hip[1] - foot.ankle[1];
  const span = Math.min(Math.hypot(hip[0] - foot.ankle[0], ahead, high), THIGH_M + SHIN_M);
  const cosine = (SHIN_M ** 2 + span ** 2 - THIGH_M ** 2) / (2 * SHIN_M * span);
  const shinTilt = Math.atan2(ahead, high) + Math.acos(clamp(cosine, -1, 1));
  const room = ANKLE_ROOM_RAD[gait] - shinTilt;
  const blend = ROOM_BLEND_RAD[gait];
  const near = blend && Math.max(blend - Math.abs(foot.pitch - room), 0) / blend;
  return Math.min(foot.pitch, room) - (near * near * blend) / 4;
}
