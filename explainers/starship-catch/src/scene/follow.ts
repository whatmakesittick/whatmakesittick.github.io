import { lerp, smoothstep } from '@core/math';
import type { ChaseTarget, Point, VehicleReading } from '../ids';
import {
  BOOSTER_RUN,
  CATCH,
  SETTLE_TRAVEL_M,
  SHIP_RUN,
  inOrbit,
  orbitShare,
  vehicleReading,
} from '../model';
import { chaseTargetOf } from './pose';

const BOOSTER_END = chaseTargetOf(
  vehicleReading('booster', BOOSTER_RUN.end, CATCH.boosterBeamTop, SETTLE_TRAVEL_M),
);
const SHIP_START = chaseTargetOf(vehicleReading('ship', SHIP_RUN.start, CATCH.shipBeamTop));

function lerpPoint(from: Point, to: Point, share: number): Point {
  return [lerp(from[0], to[0], share), lerp(from[1], to[1], share), lerp(from[2], to[2], share)];
}

export function chaseTargetAt(phase: number, vehicle: VehicleReading): ChaseTarget {
  if (!inOrbit(phase)) return chaseTargetOf(vehicle);
  const share = smoothstep(orbitShare(phase), 0, 1);
  return {
    position: lerpPoint(BOOSTER_END.position, SHIP_START.position, share),
    heading: 0,
    pitch: lerp(BOOSTER_END.pitch, SHIP_START.pitch, share),
    roll: 0,
    span: lerp(BOOSTER_END.span, SHIP_START.span, share),
  };
}
