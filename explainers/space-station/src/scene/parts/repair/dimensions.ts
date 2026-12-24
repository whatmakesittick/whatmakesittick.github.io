import type { Point3 } from '../../geometry/repair/solids';

export const PUMP = {
  length: 1.75,
  height: 0.91,
  width: 1.27,
  base: 0.1,
  coverEnd: 0.68,
  coverStart: -0.865,
  coverWidth: 1.22,
  panel: { x: 0.785, top: 0.8, thickness: 0.14 },
} as const;

export const LINE = { thick: 0.038, thin: 0.013, lagging: 0.017 } as const;

export interface FluidPort {
  readonly name: 'M1' | 'M2' | 'M3' | 'M4';
  readonly at: Point3;
  readonly bore: number;
}

const PORT_Y = PUMP.panel.top;
const PORT_X = PUMP.panel.x;

export const FLUID_PORTS: readonly FluidPort[] = [
  { name: 'M1', at: [PORT_X, PORT_Y, -0.46], bore: LINE.thick },
  { name: 'M2', at: [PORT_X, PORT_Y, -0.25], bore: LINE.thick },
  { name: 'M3', at: [PORT_X, PORT_Y, -0.04], bore: LINE.thick },
  { name: 'M4', at: [PORT_X, PORT_Y, 0.13], bore: LINE.thin },
];
export const PORT_LEAN = -0.32;

export const PLUG_PORTS: readonly Point3[] = [
  [PORT_X - 0.03, PORT_Y, 0.27],
  [PORT_X + 0.03, PORT_Y, 0.34],
  [PORT_X - 0.03, PORT_Y, 0.41],
  [PORT_X + 0.03, PORT_Y, 0.48],
  [PORT_X - 0.03, PORT_Y, 0.55],
];

export const BOLTS: readonly Point3[] = [
  [-0.79, 0, -0.55],
  [-0.79, 0, 0.55],
  [0.79, 0, -0.55],
  [0.79, 0, 0.55],
];

export const GRIP_RAIL = {
  y: 0.7,
  z: PUMP.coverWidth / 2 + 0.075,
  x: 0.3,
  length: 0.36,
  lift: 0.046,
} as const;

export const INBOARD_RAIL = {
  x: PUMP.coverStart - 0.075,
  z: -0.16,
  from: 0.15,
  to: 0.85,
  lift: 0.062,
} as const;

export const BOOM_THICKNESS = 0.36;
export const ARM_BOOM = 7.1;
export const BOOM_SPACING = 0.42;
export const WRIST_IN_HAND: Point3 = [0.34, -1.8, -0.65];
