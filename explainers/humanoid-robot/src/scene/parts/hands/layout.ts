import { FULL_TURN } from '@core/math';
import type { Point } from '../../../ids';
import { DIGITS } from './rig';

export const CABLE_PULLEY_RADIUS_M = 0.0075;
export const CABLES_PER_DIGIT = 4;
export const FERRULE = { radius: 0.0028, length: 0.006 };
export const WRIST_LEVERS: readonly Point[] = [
  [0.031, -0.004, 0],
  [0.0028, -0.004, 0.031],
];
export const GUIDE_PLATE_Y = -0.226;
export const GUIDE_PLATE_THICKNESS = 0.004;

interface Motor {
  readonly joint?: string;
  readonly gain?: number;
  readonly lever?: number;
  readonly radius?: number;
  readonly rod?: number;
}

export interface ForearmActuator extends Motor {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly rod: number;
  readonly top: number;
  readonly bottom: number;
  readonly rest: number;
  readonly cable: number;
}

const WRIST_MOTOR = { gain: -0.022, radius: 0.0058, rod: 0.0024 };
const RINGS = [
  {
    radius: 0.032,
    count: 17,
    top: -0.03,
    bottom: -0.148,
    rod: 0.04,
    phase: 0,
    motors: {
      0: { ...WRIST_MOTOR, joint: 'WristPitch', lever: 0 },
      4: { ...WRIST_MOTOR, joint: 'WristYaw', lever: 1 },
    } as Record<number, Motor>,
  },
  {
    radius: 0.0195,
    count: 8,
    top: -0.05,
    bottom: -0.166,
    rod: 0.03,
    phase: Math.PI / 8,
    motors: { 1: { joint: 'ThumbSwing', gain: CABLE_PULLEY_RADIUS_M }, 4: {}, 6: {} } as Record<
      number,
      Motor
    >,
  },
];
const DIGIT_ORDER = ['Little', 'Ring', 'Middle', 'Thumb', 'Index'] as const;

function wrapped(angle: number): number {
  const shifted = angle + Math.PI * 0.8;
  return shifted > FULL_TURN ? shifted - FULL_TURN : shifted;
}

function buildActuators(): ForearmActuator[] {
  const slots = RINGS.flatMap((ring) =>
    Array.from({ length: ring.count }, (_, i) => {
      const angle = ring.phase + (i * FULL_TURN) / ring.count;
      const motor = ring.motors[i];
      return {
        angle,
        motor,
        x: ring.radius * Math.cos(angle),
        z: ring.radius * Math.sin(angle),
        radius: 0.005,
        rod: 0.0018,
        top: ring.top,
        bottom: ring.bottom,
        rest: ring.bottom - ring.rod,
        cable: -1,
        ...motor,
      };
    }),
  );
  slots
    .filter(({ motor }) => !motor)
    .sort((a, b) => wrapped(a.angle) - wrapped(b.angle))
    .forEach((slot, order) => {
      const digit = DIGITS.indexOf(DIGIT_ORDER[Math.floor(order / CABLES_PER_DIGIT)]);
      slot.cable = digit * CABLES_PER_DIGIT + (order % CABLES_PER_DIGIT);
    });
  return slots;
}

export const FOREARM_ACTUATORS: readonly ForearmActuator[] = buildActuators();
