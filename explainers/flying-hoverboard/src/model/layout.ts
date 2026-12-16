import { smoothstep } from '@core/math';
import type { Extent, RegionSpec } from '@core/scene/regions';
import { MOTOR_IDS } from '../ids';
import type { MotorGroupPartId, MotorId, PlanOffset, SpinDirection, SurfaceKind } from '../ids';
import { BATTERY_KG, BOARD_KG } from './constants';

export interface PadSpec {
  centre: PlanOffset;
  length: number;
  width: number;
}

export const PADS = {
  takeOff: { centre: [0, 0], length: 10, width: 8 },
  landing: { centre: [272, 0], length: 10, width: 8 },
} as const satisfies Record<string, PadSpec>;

export const WATER_Y = -0.6;
export const WATER_SPAN: Extent = [5, 267];

export const GORGE = {
  extent: [-150, 450] as Extent,
  halfWidth: 30,
  bedY: -3,
  bankWidth: 2,
  heelBankTop: 2,
  heelCliffFoot: 32,
  heelCliffTop: 70,
  heelCliffHeight: 140,
  toeBeachEnd: 38,
  toeBeachTop: 1,
  toeTerraceStart: 40,
  toeTerraceEnd: 70,
  toeTerraceY: 6,
  toeSlopeEnd: 160,
  toeSlopeTop: 60,
  bend: 0.003,
} as const;

export const GORGE_BOUNDS: RegionSpec = { x: GORGE.extent, y: [-1, 140], z: [-70, 70] };

export function riverCentreZ(x: number): number {
  const below = Math.max(0, GORGE.extent[0] - x);
  const beyond = Math.max(0, x - GORGE.extent[1]);
  return GORGE.bend * (below * below - beyond * beyond);
}

function toeSide(across: number): number {
  if (across < GORGE.toeBeachEnd)
    return (
      WATER_Y +
      (GORGE.toeBeachTop - WATER_Y) * smoothstep(across, GORGE.halfWidth, GORGE.toeBeachEnd)
    );
  if (across < GORGE.toeTerraceEnd)
    return (
      GORGE.toeBeachTop +
      (GORGE.toeTerraceY - GORGE.toeBeachTop) *
        smoothstep(across, GORGE.toeBeachEnd, GORGE.toeTerraceStart)
    );
  return (
    GORGE.toeTerraceY +
    (GORGE.toeSlopeTop - GORGE.toeTerraceY) *
      smoothstep(across, GORGE.toeTerraceEnd, GORGE.toeSlopeEnd)
  );
}

function heelSide(across: number): number {
  if (across < GORGE.heelCliffFoot)
    return (
      WATER_Y +
      (GORGE.heelBankTop - WATER_Y) * smoothstep(across, GORGE.halfWidth, GORGE.heelCliffFoot)
    );
  return (
    GORGE.heelBankTop +
    (GORGE.heelCliffHeight - GORGE.heelBankTop) *
      smoothstep(across, GORGE.heelCliffFoot, GORGE.heelCliffTop)
  );
}

export function terrainHeightAt(x: number, z: number): number {
  const offset = z - riverCentreZ(x);
  const across = Math.abs(offset);
  if (across <= GORGE.halfWidth - GORGE.bankWidth) return GORGE.bedY;
  if (across <= GORGE.halfWidth)
    return (
      GORGE.bedY +
      (WATER_Y - GORGE.bedY) *
        smoothstep(across, GORGE.halfWidth - GORGE.bankWidth, GORGE.halfWidth)
    );
  return offset > 0 ? toeSide(across) : heelSide(across);
}

export function surfaceAt(x: number): SurfaceKind {
  if (x < WATER_SPAN[0]) return 'pad';
  if (x > WATER_SPAN[1]) return 'platform';
  return 'water';
}

export function surfaceY(kind: SurfaceKind): number {
  return kind === 'water' ? WATER_Y : 0;
}

export const BOARD = {
  deck: {
    length: 2.1,
    width: 0.72,
    endWidth: 0.4,
    shoulderX: 0.75,
    underside: 0.5,
    top: 0.56,
    rim: 0.07,
  },
  centrePlate: { length: 0.7, width: 0.5 },
  lightRim: { height: 0.02, belowTop: 0.01 },
  legs: { x: 0.75, z: 0.3, radius: 0.015 },
  arms: { y: 0.47, radius: 0.02, cornerRoot: [0.95, 0.2] as PlanOffset },
  motor: { canTop: 0.4, canBottom: 0.26, canRadius: 0.05 },
  propY: 0.22,
  propChord: 0.055,
  controller: { length: 0.11, width: 0.06, height: 0.08, bottom: 0.49 },
  bindings: { x: 0.27, noseAngleDeg: 15, tailAngleDeg: -6, length: 0.3, width: 0.25 },
  battery: { size: [0.24, 0.28, 0.3] as const },
} as const;

export const PROP_Y = BOARD.propY;

const DECK_HALF_LENGTH = BOARD.deck.length / 2;
const DECK_HALF_WIDTH = BOARD.deck.width / 2;
const DECK_END_HALF = BOARD.deck.endWidth / 2;
const DECK_SHOULDER_X = BOARD.deck.shoulderX;

export const DECK_OUTLINE: readonly PlanOffset[] = [
  [DECK_HALF_LENGTH, -DECK_END_HALF],
  [DECK_HALF_LENGTH, DECK_END_HALF],
  [DECK_SHOULDER_X, DECK_HALF_WIDTH],
  [-DECK_SHOULDER_X, DECK_HALF_WIDTH],
  [-DECK_HALF_LENGTH, DECK_END_HALF],
  [-DECK_HALF_LENGTH, -DECK_END_HALF],
  [-DECK_SHOULDER_X, -DECK_HALF_WIDTH],
  [DECK_SHOULDER_X, -DECK_HALF_WIDTH],
];

export interface MotorSpec {
  id: MotorId;
  x: number;
  z: number;
  spin: SpinDirection;
  group: MotorGroupPartId;
}

const MOTOR_PLAN: Readonly<Record<MotorId, Omit<MotorSpec, 'id'>>> = {
  cornerNoseToe: { x: 1.1, z: 0.46, spin: 'cw', group: 'cornerMotors' },
  cornerNoseHeel: { x: 1.1, z: -0.46, spin: 'ccw', group: 'cornerMotors' },
  cornerTailToe: { x: -1.1, z: 0.46, spin: 'ccw', group: 'cornerMotors' },
  cornerTailHeel: { x: -1.1, z: -0.46, spin: 'cw', group: 'cornerMotors' },
  sideNoseToe: { x: 0.36, z: 0.78, spin: 'ccw', group: 'sideMotors' },
  sideNoseHeel: { x: 0.36, z: -0.78, spin: 'cw', group: 'sideMotors' },
  sideTailToe: { x: -0.36, z: 0.78, spin: 'cw', group: 'sideMotors' },
  sideTailHeel: { x: -0.36, z: -0.78, spin: 'ccw', group: 'sideMotors' },
  centreNose: { x: 0.36, z: 0, spin: 'cw', group: 'centreMotors' },
  centreTail: { x: -0.36, z: 0, spin: 'ccw', group: 'centreMotors' },
};

export const MOTORS: readonly MotorSpec[] = MOTOR_IDS.map((id) => ({ id, ...MOTOR_PLAN[id] }));

export const SPIN_SIGNS: readonly number[] = MOTORS.map((motor) => (motor.spin === 'cw' ? 1 : -1));

export const LEG_POSITIONS: readonly PlanOffset[] = [1, -1].flatMap((sx) =>
  [1, -1].map((sz): PlanOffset => [sx * BOARD.legs.x, sz * BOARD.legs.z]),
);

export const RIDER = { stature: 1.77, soleY: 0.59, comY: 1.54 } as const;

export const MASS_HEIGHTS = { board: 0.45, battery: 0.8 } as const;

export function comHeight(riderKg: number): number {
  const total = riderKg + BOARD_KG + BATTERY_KG;
  return (
    (BOARD_KG * MASS_HEIGHTS.board + BATTERY_KG * MASS_HEIGHTS.battery + riderKg * RIDER.comY) /
    total
  );
}
