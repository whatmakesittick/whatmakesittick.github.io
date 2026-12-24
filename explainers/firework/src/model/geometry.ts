import { toRadians } from '@core/math';
import type { AreaShape, Point } from '../ids';

export const MM_PER_M = 1000;
export const REAL_SIZE = 1 / MM_PER_M;

export const SHELL = { radius: 75, wall: 3.5, paper: 1.5 } as const;
export const SHELL_INSIDE = SHELL.radius - SHELL.wall - SHELL.paper;

export const OUTER = { orbit: 62, size: 15.5 } as const;
export const INNER = { orbit: 34, size: 11 } as const;
export const RING = { orbit: 56, size: 12, count: 28, tilt: toRadians(24) } as const;
export const PATTERN = { reach: 56, size: 12, plane: 6 } as const;
export const HEART = { count: 26 } as const;
export const SMILEY = {
  face: { count: 24, orbit: PATTERN.reach },
  eyes: { apart: 19, low: 13, high: 26 },
  mouth: { count: 7, orbit: 34, middle: 2, half: toRadians(66) },
} as const;
export const FIVE_POINTED_STAR = { points: 5, notch: 28, fromTip: 13.4, onEdge: 3 } as const;
export const SPIRAL = { count: 28, end: 22, turns: 1.4 } as const;
export const SHEET = { radius: 64, thickness: 1 } as const;

export const FUSE_PATH = { bottom: -92, top: -2, width: 11 } as const;

export const SHELL_ON_STAND: Point = [0, 118, 0];

export const TUBE = { length: 900, bore: 156, wall: 6, shellStart: 130 } as const;
export const TRAVEL_IN_TUBE = TUBE.length - TUBE.shellStart;
export const TRAVEL_AFTER = 670;

export const STAR_CUT_SCALE = 5;

export const WATER = { level: 0, radius: 1500 } as const;
export const SKY = { nearHills: 1500, farHills: 2300, dome: 6000 } as const;
export const JETTY = { from: 400, to: 440, eyeHeight: 2.6 } as const;

const STAR_PLACES: Readonly<Record<AreaShape, Point>> = {
  tall: [0, 125, 0],
  wide: [-130, 0, 0],
};

export function starPlace(shape: AreaShape): Point {
  return STAR_PLACES[shape];
}

export const SIDE_TURN = Math.PI / 2;

export function turned([x, y, z]: Point, turn: number): Point {
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  return [x * cos + z * sin, y, z * cos - x * sin];
}
