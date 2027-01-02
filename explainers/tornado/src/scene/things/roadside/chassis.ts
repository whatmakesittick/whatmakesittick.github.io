import type { Coat, Solid } from '../solid';
import { HULL } from './hull';

const FLOOR: Coat = { color: '#66625c', gloss: 0.1 };
const STEEL: Coat = { color: '#3b3937', gloss: 0.3 };
const PIPE: Coat = { color: '#8a8378', gloss: 0.5 };
const SIDES = [-1, 1] as const;
const LYING = [Math.PI / 2, 0, 0] as const;
const ACROSS = [0, 0, Math.PI / 2] as const;
const CROSSBARS_M = [-2.35, -0.95, 0.35, 2.3] as const;

export function chassis(solid: Solid): void {
  solid.box([1.3, 0.014, 5], [0, 0.363, 0.05], FLOOR);
  SIDES.forEach((east) => solid.box([0.1, 0.11, 4.9], [east * 0.47, 0.335, 0.03], STEEL));
  CROSSBARS_M.forEach((z) => solid.box([0.9, 0.05, 0.09], [0, 0.34, z], STEEL));
  const [front, back] = HULL.axles;
  solid.box([1.4, 0.09, 0.14], [0, 0.35, front], STEEL);
  solid.tube([0.05, 0.05], 1.45, [0, 0.35, back], STEEL, { turn: ACROSS });
  solid.tube([0.16, 0.16], 0.24, [0, 0.34, back], STEEL, { turn: LYING, sides: 14 });
  solid.box([0.42, 0.14, 1.1], [0, 0.34, 1.05], STEEL);
  solid.tube([0.04, 0.04], 2.1, [0, 0.33, -0.58], PIPE, { turn: LYING });
  solid.box([0.34, 0.16, 0.95], [-0.25, 0.35, -0.45], FLOOR);
  solid.tube([0.03, 0.03], 3.5, [0.31, 0.33, -0.75], PIPE, { turn: LYING, sides: 8 });
  solid.tube([0.11, 0.11], 0.62, [0.31, 0.32, -0.55], PIPE, { turn: LYING });
}
