import { toRadians } from '@core/math';
import type { PartId, Point } from '../../../ids';
import { BATTERY_PACKS, GEAR_SEGMENTS, V_TAIL } from '../../../model/layout';
import { tailPoint, wingStation, wingSurfaceY } from './foil';
import { MAIN_SPAT } from './gear';
import { bodyPoint } from './shape';

const CLEARANCE_M = 0.06;
const CABIN = { x: 1.0, around: 0.45 } as const;
const WING_SPAN_M = 3.6;
const TAIL = { span: 1.4, around: 0.734 } as const;
const SPAT_LIFT_M = 0.05;
const RIGHT = 1;

function cabinPoint(): Point {
  const [x, y, z] = bodyPoint(CABIN.x, CABIN.around * Math.PI);
  return [x, y, z + CLEARANCE_M];
}

function abovePoint(x: number, absZ: number): Point {
  return [x, wingSurfaceY(x, absZ, 1) + CLEARANCE_M, RIGHT * absZ];
}

function wingPoint(): Point {
  const { leadingEdge, chord } = wingStation(WING_SPAN_M);
  return abovePoint(leadingEdge - chord / 2, WING_SPAN_M);
}

function tailAnchor(): Point {
  const [x, y, z] = tailPoint(RIGHT * TAIL.span, TAIL.around);
  const dihedral = toRadians(V_TAIL.dihedralDeg);
  return [x, y - Math.cos(dihedral) * CLEARANCE_M, z + Math.sin(dihedral) * CLEARANCE_M];
}

function gearPoint(): Point {
  const [x, y, z] = GEAR_SEGMENTS[2].to;
  return [x, y + SPAT_LIFT_M, z + MAIN_SPAT[2] + CLEARANCE_M];
}

function batteryPoint(): Point {
  const { from, to } = BATTERY_PACKS[2];
  return abovePoint((from[0] + to[0]) / 2, (from[2] + to[2]) / 2);
}

export function labelPoints(): Readonly<Partial<Record<PartId, Point>>> {
  return {
    cabin: cabinPoint(),
    wing: wingPoint(),
    vTail: tailAnchor(),
    gear: gearPoint(),
    battery: batteryPoint(),
  };
}
