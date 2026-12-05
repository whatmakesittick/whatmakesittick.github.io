import { FULL_TURN, smoothstep, toRadians } from '@core/math';
import { interpolateTable } from './shareTable';
import type { ShareTable } from './shareTable';

const ARCH_HUMP_DEG: ShareTable = [
  [0.2, -10],
  [0.35, -8],
  [0.45, -4],
  [0.55, 0],
  [0.65, 5],
  [0.75, 9],
  [0.85, 12],
  [1, 12],
];
const ARCH_LIFT_DEG: ShareTable = [
  [0.55, 0],
  [0.62, -8],
  [0.7, -22],
  [0.78, -36],
  [0.86, -48],
  [0.92, -56],
  [1, -58],
];
const ARCH_HUMP_SPAN = [0, 0.45] as const;
const ARCH_LIFT_SPAN = [0.25, 1] as const;

const REST_HANG_DEG: ShareTable = [
  [0.5, 0],
  [0.65, 2],
  [0.75, 4],
  [0.85, 6],
  [0.92, 7],
  [1, 7],
];
const REST_SWAY_ENVELOPE: ShareTable = [
  [0.45, 0],
  [0.7, 0.4],
  [0.85, 0.75],
  [1, 1],
];
const REST_SWAY_YAW_RAD = toRadians(2.5);
const REST_SWAY_PITCH_RAD = toRadians(0.8);
const REST_SWAY_LAG_TURNS_PER_LENGTH = 0.6;
const REST_SWAY_START_SHARE = 0.45;

const TURN_YAW_DEG: ShareTable = [
  [0.2, 4],
  [0.3, 1.5],
  [0.4, 0],
  [0.5, -2.5],
  [0.6, -5.5],
  [0.7, -8.5],
  [0.8, -11.5],
  [0.9, -14],
  [1, -16],
];

export function archPitch(share: number, arch: number): number {
  const hump = smoothstep(arch, ARCH_HUMP_SPAN[0], ARCH_HUMP_SPAN[1]);
  const lift = smoothstep(arch, ARCH_LIFT_SPAN[0], ARCH_LIFT_SPAN[1]);
  return toRadians(
    hump * interpolateTable(ARCH_HUMP_DEG, share) + lift * interpolateTable(ARCH_LIFT_DEG, share),
  );
}

export function restPitch(share: number, rest: number, phase: number): number {
  const hang = toRadians(interpolateTable(REST_HANG_DEG, share));
  return rest * (hang + REST_SWAY_PITCH_RAD * swayWave(share, phase, Math.cos));
}

export function restYaw(share: number, rest: number, phase: number): number {
  return rest * REST_SWAY_YAW_RAD * swayWave(share, phase, Math.sin);
}

export function turnYaw(share: number, turn: number): number {
  return turn * toRadians(interpolateTable(TURN_YAW_DEG, share));
}

function swayWave(share: number, phase: number, wave: (turn: number) => number): number {
  const lag = (share - REST_SWAY_START_SHARE) * REST_SWAY_LAG_TURNS_PER_LENGTH;
  return interpolateTable(REST_SWAY_ENVELOPE, share) * wave(FULL_TURN * (phase - lag));
}
