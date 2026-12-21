import { Group } from 'three';
import { materialOf, WORLD_GROUP } from '../context';
import type { PartContext } from '../context';
import { block, emptyPaint, paintMeshes, ring, rod, SIDES } from './shapes';
import type { Paint } from './shapes';

export const CART = { x: 1.2, z: -0.05, yaw: -0.35, width: 0.6, depth: 0.42 } as const;
const SHELVES = [0.22, 0.8] as const;
const TOP = 0.82;
const TUBE = 0.012;
const WHEEL = 0.045;
const HANDLE = 0.98;

function frame({ steel, black }: Paint): void {
  const [hw, hd] = [CART.width / 2 - 0.02, CART.depth / 2 - 0.02];
  SHELVES.forEach((y) => {
    steel.push(block([CART.width, 0.02, CART.depth], [0, y, 0], 0.006));
    black.push(block([CART.width - 0.06, 0.004, CART.depth - 0.06], [0, y + 0.011, 0], 0.001));
  });
  SIDES.forEach((a) =>
    SIDES.forEach((b) => {
      const [x, z] = [a * hw, b * hd];
      const axle = WHEEL * 2;
      steel.push(
        rod([x, axle + 0.02, z], [x, TOP, z], TUBE, 10),
        block([0.05, 0.02, 0.04], [x, axle + 0.03, z], 0.004),
      );
      black.push(rod([x - 0.025 / 2, WHEEL, z], [x + 0.025 / 2, WHEEL, z], WHEEL, 16));
    }),
  );
  const x = -CART.width / 2 - 0.03;
  steel.push(
    rod([x, 0.75, -hd], [x, HANDLE, -hd], TUBE, 10),
    rod([x, 0.75, hd], [x, HANDLE, hd], TUBE, 10),
    rod([x, HANDLE, -hd], [x, HANDLE, hd], TUBE, 10),
  );
  black.push(rod([x, HANDLE, -hd + 0.06], [x, HANDLE, hd - 0.06], 0.017, 12));
}

function load({ steel, black, yellow, chain }: Paint): void {
  const top = SHELVES[1] + 0.013;
  const lower = SHELVES[0] + 0.013;
  yellow.push(block([0.24, 0.07, 0.17], [-0.12, top + 0.035, -0.06], 0.008));
  black.push(block([0.22, 0.004, 0.15], [-0.12, top + 0.068, -0.06], 0.001));
  for (let i = 0; i < 6; i += 1) {
    const x = -0.2 + (i % 3) * 0.07;
    const z = -0.1 + Math.floor(i / 3) * 0.07;
    chain.push(rod([x, top + 0.07, z], [x, top + 0.085, z], 0.008, 6));
  }
  black.push(
    ...[0.012, 0.034].map((dy) => ring([0.15, top + dy, 0.06], 0.07, 0.011, [Math.PI / 2, 0, 0])),
    block([0.3, 0.16, 0.3], [-0.1, lower + 0.08, 0], 0.01),
    block([0.18, 0.1, 0.24], [0.18, lower + 0.05, 0.02], 0.01),
  );
  steel.push(rod([0.08, top + 0.025, -0.1], [0.26, top + 0.025, -0.1], 0.025, 16));
}

export function buildCart(context: PartContext): Group {
  const paint = emptyPaint();
  frame(paint);
  load(paint);
  const group = new Group();
  group.add(...paintMeshes(context, paint, (finish) => materialOf(context, WORLD_GROUP, finish)));
  group.position.set(CART.x, 0, CART.z);
  group.rotation.y = CART.yaw;
  return group;
}
