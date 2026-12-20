import { Group } from 'three';
import { FINISH } from '../../finishes';
import { materialOf, meshOf, WORLD_GROUP } from '../context';
import type { PartContext } from '../context';
import { emptyPaint } from './gantry';
import type { Paint } from './gantry';
import { block, merged, ring, rod } from './shapes';

export const CART = { x: 1.2, z: -0.05, yaw: -0.35, width: 0.6, depth: 0.42 } as const;
const SHELVES = [0.22, 0.8] as const;
const TOP = 0.82;
const POST_RADIUS = 0.012;
const WHEEL = { radius: 0.045, width: 0.025 } as const;
const HANDLE = { height: 0.98, radius: 0.012 } as const;

function frame(paint: Paint): void {
  const [hw, hd] = [CART.width / 2 - 0.02, CART.depth / 2 - 0.02];
  SHELVES.forEach((y) => {
    paint.steel.push(block([CART.width, 0.02, CART.depth], [0, y, 0], 0.006));
    paint.black.push(
      block([CART.width - 0.06, 0.004, CART.depth - 0.06], [0, y + 0.011, 0], 0.001),
    );
  });
  [-1, 1].forEach((a) =>
    [-1, 1].forEach((b) => {
      const [x, z] = [a * hw, b * hd];
      paint.steel.push(rod([x, WHEEL.radius * 2 + 0.02, z], [x, TOP, z], POST_RADIUS, 10));
      paint.steel.push(block([0.05, 0.02, 0.04], [x, WHEEL.radius * 2 + 0.03, z], 0.004));
      paint.black.push(
        rod(
          [x - WHEEL.width / 2, WHEEL.radius, z],
          [x + WHEEL.width / 2, WHEEL.radius, z],
          WHEEL.radius,
          16,
        ),
      );
    }),
  );
  const handleX = -CART.width / 2 - 0.03;
  paint.steel.push(
    rod([handleX, 0.75, -hd], [handleX, HANDLE.height, -hd], HANDLE.radius, 10),
    rod([handleX, 0.75, hd], [handleX, HANDLE.height, hd], HANDLE.radius, 10),
    rod([handleX, HANDLE.height, -hd], [handleX, HANDLE.height, hd], HANDLE.radius, 10),
  );
  paint.black.push(
    rod([handleX, HANDLE.height, -hd + 0.06], [handleX, HANDLE.height, hd - 0.06], 0.017, 12),
  );
}

function load(paint: Paint): void {
  const top = SHELVES[1] + 0.013;
  paint.yellow.push(block([0.24, 0.07, 0.17], [-0.12, top + 0.035, -0.06], 0.008));
  paint.black.push(block([0.22, 0.004, 0.15], [-0.12, top + 0.068, -0.06], 0.001));
  for (let i = 0; i < 6; i += 1) {
    const x = -0.2 + (i % 3) * 0.07;
    const z = -0.1 + Math.floor(i / 3) * 0.07;
    paint.chain.push(rod([x, top + 0.07, z], [x, top + 0.085, z], 0.008, 6));
  }
  paint.black.push(
    ring([0.15, top + 0.012, 0.06], 0.07, 0.011, [Math.PI / 2, 0, 0]),
    ring([0.15, top + 0.034, 0.06], 0.07, 0.011, [Math.PI / 2, 0, 0]),
  );
  paint.steel.push(rod([0.08, top + 0.025, -0.1], [0.26, top + 0.025, -0.1], 0.025, 16));
  const lower = SHELVES[0] + 0.013;
  paint.black.push(
    block([0.3, 0.16, 0.3], [-0.1, lower + 0.08, 0], 0.01),
    block([0.18, 0.1, 0.24], [0.18, lower + 0.05, 0.02], 0.01),
  );
}

export function buildCart(context: PartContext): Group {
  const paint = emptyPaint();
  frame(paint);
  load(paint);
  const group = new Group();
  const pairs = [
    [paint.steel, FINISH.fixtureSteel],
    [paint.black, FINISH.satinBlack],
    [paint.yellow, FINISH.safetyYellow],
    [paint.chain, FINISH.darkSteel],
  ] as const;
  pairs.forEach(([parts, finish]) =>
    group.add(meshOf(context, merged(parts), materialOf(context, WORLD_GROUP, finish))),
  );
  group.position.set(CART.x, 0, CART.z);
  group.rotation.y = CART.yaw;
  return group;
}
