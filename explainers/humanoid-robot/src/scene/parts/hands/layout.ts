import type { Point } from '../../../ids';
import { DIGITS } from './rig';

export const CABLE_PULLEY_RADIUS_M = 0.0075;
export const CABLES_PER_DIGIT = 4;
export const CABLE_COUNT = DIGITS.length * CABLES_PER_DIGIT;
export const FOREARM_LENGTH_M = 0.256;

export type ActuatorRole = 'cable' | 'thumbSwing' | 'spread' | 'wristPitch' | 'wristYaw';

export interface ForearmActuator {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly top: number;
  readonly bottom: number;
  readonly rodRest: number;
  readonly role: ActuatorRole;
  readonly cable: number;
}

export const OUTER_RING = { radius: 0.032, count: 17, top: -0.03, bottom: -0.148, rod: 0.04 };
export const INNER_RING = { radius: 0.0195, count: 8, top: -0.05, bottom: -0.166, rod: 0.03 };
export const ACTUATOR_RADIUS = 0.005;
export const WRIST_LINEAR_RADIUS = 0.0058;
export const ROD_RADIUS = 0.0018;
export const FERRULE = { radius: 0.0028, length: 0.006 };
export const CENTRAL_ROTARY = { radius: 0.0105, top: -0.04, bottom: -0.184, shaft: 0.0045 };
export const WRIST_PITCH_SLOT = 0;
export const WRIST_YAW_SLOT = 4;
export const THUMB_SWING_SLOT = 1;
export const SPREAD_SLOTS = [4, 6];
export const WRIST_TRAVEL_PER_RAD = 0.022;
export const WRIST_LEVERS: readonly Point[] = [
  [0.031, -0.004, 0],
  [0.0028, -0.004, 0.031],
];

export const FRAME = {
  radius: 0.0405,
  wristRadius: 0.026,
  elbowRing: -0.02,
  midRing: -0.16,
  wristRing: -0.238,
  rail: 0.0024,
  ring: 0.0032,
  coverInner: 0.0385,
  coverOuter: 0.0418,
  coverTop: -0.026,
  coverBottom: -0.154,
};

export const GUIDE_PLATE_Y = -0.226;
export const GUIDE_PLATE_THICKNESS = 0.004;

const DIGIT_ORDER = ['Little', 'Ring', 'Middle', 'Thumb', 'Index'] as const;

function ringSlot(ring: typeof OUTER_RING, i: number, phase: number) {
  const angle = phase + (i * 2 * Math.PI) / ring.count;
  return { x: ring.radius * Math.cos(angle), z: ring.radius * Math.sin(angle), angle };
}

function outerRole(i: number): ActuatorRole {
  if (i === WRIST_PITCH_SLOT) return 'wristPitch';
  if (i === WRIST_YAW_SLOT) return 'wristYaw';
  return 'cable';
}

function innerRole(i: number): ActuatorRole {
  if (i === THUMB_SWING_SLOT) return 'thumbSwing';
  return SPREAD_SLOTS.includes(i) ? 'spread' : 'cable';
}

function buildActuators(): ForearmActuator[] {
  const slots = [
    ...Array.from({ length: OUTER_RING.count }, (_, i) => ({
      ...ringSlot(OUTER_RING, i, 0),
      ring: OUTER_RING,
      role: outerRole(i),
    })),
    ...Array.from({ length: INNER_RING.count }, (_, i) => ({
      ...ringSlot(INNER_RING, i, Math.PI / INNER_RING.count),
      ring: INNER_RING,
      role: innerRole(i),
    })),
  ];
  const cableSlots = slots
    .filter(({ role }) => role === 'cable')
    .sort((a, b) => wrapped(a.angle) - wrapped(b.angle));
  return slots.map((slot) => {
    const wrist = slot.role === 'wristPitch' || slot.role === 'wristYaw';
    const order = cableSlots.indexOf(slot);
    return {
      x: slot.x,
      z: slot.z,
      radius: wrist ? WRIST_LINEAR_RADIUS : ACTUATOR_RADIUS,
      top: slot.ring.top,
      bottom: slot.ring.bottom,
      rodRest: slot.ring.rod,
      role: slot.role,
      cable: order < 0 ? -1 : cableIndexAt(order),
    };
  });
}

function wrapped(angle: number): number {
  const shifted = angle + Math.PI * 0.8;
  return shifted > Math.PI * 2 ? shifted - Math.PI * 2 : shifted;
}

function cableIndexAt(order: number): number {
  const digit = DIGITS.indexOf(DIGIT_ORDER[Math.floor(order / CABLES_PER_DIGIT)]);
  return digit * CABLES_PER_DIGIT + (order % CABLES_PER_DIGIT);
}

export const FOREARM_ACTUATORS: readonly ForearmActuator[] = buildActuators();

export function ferrulePoint(actuator: ForearmActuator, travel: number): Point {
  return [actuator.x, actuator.bottom - actuator.rodRest + travel - FERRULE.length, actuator.z];
}

const WRIST_EXITS: Readonly<Record<(typeof DIGITS)[number], readonly [number, number]>> = {
  Thumb: [0.008, 0.013],
  Index: [0.001, 0.012],
  Middle: [0.001, 0.004],
  Ring: [0.001, -0.004],
  Little: [0.001, -0.012],
};
const EXIT_SPACING = 0.0013;

export function wristExit(digit: number, cable: number): readonly [number, number] {
  const [x, z] = WRIST_EXITS[DIGITS[digit]];
  const lateral = (cable - (CABLES_PER_DIGIT - 1) / 2) * EXIT_SPACING;
  return digit === 0 ? [x + lateral, z] : [x, z + lateral];
}
