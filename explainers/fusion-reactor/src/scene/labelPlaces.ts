import { QUARTER_TURN } from '@core/math';
import type { AssemblyState, Point } from '../ids';
import {
  CRYOSTAT,
  MAGNET,
  NEAR_MAGNET_ANGLES,
  PLASMA,
  RING_COILS,
  VESSEL,
  cylinderPoint,
  ringPoint,
} from '../model';
import { KINK_CONTACT_PHI } from './constants';

const FIELD_LINE_REACH_M = 0.47;
const FIELD_LINE_HEIGHT = 1.7;
const PORT_END_M = 4.16;

export const HALF_PARTS = ['magnets', 'ringCoils', 'vessel', 'wall', 'ports'] as const;
export type HalfPart = (typeof HALF_PARTS)[number];

type HalfPlaces = Readonly<Record<HalfPart, Point>>;

const COIL = RING_COILS[2];
const [FIRST, SECOND, THIRD, FOURTH] = NEAR_MAGNET_ANGLES;
const CUT_RADIUS = { vessel: VESSEL.outerRadius - 0.05, wall: 1.24 } as const;

export const NEAR_PLACES: HalfPlaces = {
  magnets: cylinderPoint(MAGNET.outerLeg[1], -0.3, FIRST),
  ringCoils: cylinderPoint(COIL.radius[1], COIL.height[1], THIRD),
  vessel: cylinderPoint(VESSEL.outerRadius, -0.6, FIRST),
  wall: cylinderPoint(CUT_RADIUS.wall, 0.6, SECOND),
  ports: cylinderPoint(PORT_END_M, 0, (THIRD + FOURTH) / 2),
};

const LEG_MIDDLE = (MAGNET.outerLeg[0] + MAGNET.outerLeg[1]) / 2;
const LEG_SIDE = 0.05;
const OUTBOARD_TILES = 2.38;
const LOW_CUT_RADIUS = 2.36;

export const FAR_PLACES: HalfPlaces = {
  magnets: cylinderPoint(MAGNET.outerLeg[1], 0.1, -SECOND),
  ringCoils: cylinderPoint(COIL.radius[1], COIL.height[1], -SECOND),
  vessel: cylinderPoint(LOW_CUT_RADIUS, -0.95, 0),
  wall: cylinderPoint(CUT_RADIUS.wall, 1.25, -FIRST),
  ports: cylinderPoint(PORT_END_M, 0, -(FIRST + SECOND) / 2),
};

export const MEETING_PLACES: HalfPlaces = {
  ...FAR_PLACES,
  wall: cylinderPoint(OUTBOARD_TILES, 0.35, -FIRST),
  magnets: cylinderPoint(LEG_MIDDLE, -0.9, LEG_SIDE - FIRST),
};

export const SHUT_PORT_PLACE = cylinderPoint(CRYOSTAT.radius + 0.05, -0.16, (FIRST + SECOND) / 2);
export const SOLENOID_PLACE: Point = [0, 1.6, 0.67];
export const CRYOSTAT_PLACE = cylinderPoint(CRYOSTAT.radius, 1, THIRD);

const BESIDE_COLUMN = 0.95;
const INSIDE_PHI = { wall: 2.06, plasma: 2.7, legs: 2.75 } as const;
export const INSIDE_WALL_PLACE = cylinderPoint(CUT_RADIUS.wall, 0.45, INSIDE_PHI.wall);
export const GLASS_PLACES: Readonly<Record<'vessel' | 'wall', Point>> = {
  vessel: ringPoint(1.1, -0.5, 0.3),
  wall: ringPoint(1.08, 0.6, -0.5),
};

export function plasmaPlace({ shot, machine }: AssemblyState, inChamber: boolean): Point {
  const besideColumn = ringPoint(1, 0, machine === 'half' ? 0 : BESIDE_COLUMN);
  const [x, y, z] = inChamber ? ringPoint(1, 0.9, INSIDE_PHI.plasma) : besideColumn;
  return [x, y + shot.lift, z];
}

export function legsPlace(inChamber: boolean): Point {
  return cylinderPoint(1.68, -1.35, inChamber ? INSIDE_PHI.legs : 0);
}

export function fieldLinePlace(twist: number): Point {
  const theta = twist * Math.PI;
  return [
    0,
    FIELD_LINE_REACH_M * FIELD_LINE_HEIGHT * Math.sin(theta),
    PLASMA.majorRadius + FIELD_LINE_REACH_M * Math.cos(theta),
  ];
}

export function contactPlace({ shot, pair }: AssemblyState): Point {
  if (pair.path.outcome === 'kink') return cylinderPoint(OUTBOARD_TILES, 0, KINK_CONTACT_PHI);
  if (shot.lift > 0 || !pair.ion.contact) return ringPoint(1, QUARTER_TURN, 0);
  return pair.ion.contact;
}
