import { CatmullRomCurve3, TubeGeometry, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import type { Point } from '../../ids';
import {
  BURN_START,
  MERGE_ENDS,
  FULL_POWER,
  MEETING_PHI,
  NEUTRON_FLIGHT_M,
  PLASMA,
  REACTION_PERIOD,
  cylinderPoint,
  reactionAt,
} from '../../model';

export const HELIUM_TRACK_STEPS = 220;
export const TRACK_SIDES = 6;

const HELIUM_TRACK_M = 0.007;
const FIELD_LINE_M = 0.005;
const FIELD_LINE_REACH_M = 0.95;
const FIELD_LINE_STEPS = 32;

export function flownAt(share: number): number {
  return Math.max(0, (share - MERGE_ENDS) / (1 - MERGE_ENDS));
}

export function neutronDistance(share: number): number {
  return flownAt(share) * NEUTRON_FLIGHT_M;
}

function heliumAt(flown: number): Point {
  const share = MERGE_ENDS + flown * (1 - MERGE_ENDS);
  const last = BURN_START + REACTION_PERIOD * Math.min(share, 1 - Number.EPSILON);
  return reactionAt(last, FULL_POWER.fusion).helium;
}

function tube(steps: number, radius: number, at: (share: number) => Point): BufferGeometry {
  const points = Array.from({ length: steps + 1 }, (_, index) => new Vector3(...at(index / steps)));
  return new TubeGeometry(new CatmullRomCurve3(points), steps, radius, TRACK_SIDES);
}

export function heliumTrack(): BufferGeometry {
  const longest = 0.999;
  return tube(HELIUM_TRACK_STEPS, HELIUM_TRACK_M, (share) => heliumAt(share * longest));
}

export function meetingFieldLine(): BufferGeometry {
  const { majorRadius } = PLASMA;
  return tube(FIELD_LINE_STEPS, FIELD_LINE_M, (share) =>
    cylinderPoint(
      majorRadius,
      0,
      MEETING_PHI + ((share * 2 - 1) * FIELD_LINE_REACH_M) / majorRadius,
    ),
  );
}
