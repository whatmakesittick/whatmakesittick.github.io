import { BoxGeometry } from 'three';
import type { BufferGeometry, Group, Matrix4 } from 'three';
import { MAGNET } from '../constants';
import { magnetInside, magnetOutside, wedgeHalfThickness } from '../geometry/magnetOutline';
import { normals } from '../geometry/profile';
import type { Point } from '../geometry/profile';
import { sweepLoops } from '../geometry/revolve';
import type { Corner } from '../geometry/revolve';
import { merged, repeat, slab, turned } from './kit';
import type { Kit } from './kit';
import { litByPlasma } from './plasmaLight';

const STEPS = 9;
const BEVEL = 0.022;
const RIM = 0.062;
const RECESS = 0.028;
const CLAMP = { every: 6, width: 0.055, proud: 0.016 } as const;
const LEAK_LEVEL = 0.8;

const FEET: readonly (readonly [readonly [number, number], readonly [number, number]])[] = [
  [
    [1.45, 1.85],
    [2.13, 2.24],
  ],
  [
    [2.5, 2.8],
    [1.8, 2.1],
  ],
  [
    [3.2, 3.6],
    [1.14, 1.46],
  ],
];
const FOOT_HALF_WIDTH = 0.11;

const at = (list: readonly Point[], index: number): Point => list[index] ?? [0, 0];

function caseGeometry(): BufferGeometry {
  const rings = [
    { edge: magnetOutside(0, STEPS), sink: BEVEL },
    { edge: magnetOutside(BEVEL, STEPS), sink: 0 },
    { edge: magnetOutside(RIM, STEPS), sink: 0 },
    { edge: magnetOutside(RIM + 0.004, STEPS), sink: RECESS },
    { edge: magnetInside(RIM + 0.004, STEPS), sink: RECESS },
    { edge: magnetInside(RIM, STEPS), sink: 0 },
    { edge: magnetInside(BEVEL, STEPS), sink: 0 },
    { edge: magnetInside(0, STEPS), sink: BEVEL },
  ];
  const stations = rings[0]?.edge.length ?? 0;
  const loops = Array.from({ length: stations }, (_, index) => {
    const side = rings.map(({ edge, sink }): Corner => {
      const [r, z] = at(edge, index);
      return [r, z, wedgeHalfThickness(r) - sink];
    });
    const back = side.map(([x, y, z]): Corner => [x, y, -z]).reverse();
    return [...side, ...back];
  });
  return sweepLoops(loops, true);
}

function clampGeometry(): BufferGeometry {
  const outside = magnetOutside(0, STEPS);
  const inside = magnetInside(0, STEPS);
  const sides = normals(outside);
  const clamps = outside.flatMap((point, index) => {
    const inner = at(inside, index);
    if (index % CLAMP.every !== 0 || point[0] < MAGNET.crown.r) return [];
    const [nr, nz] = at(sides, index);
    const length = Math.hypot(point[0] - inner[0], point[1] - inner[1]) + CLAMP.proud * 2;
    const depth = 2 * (MAGNET.halfThickness + CLAMP.proud);
    const clamp = new BoxGeometry(length, CLAMP.width, depth);
    clamp.rotateZ(Math.atan2(nz, nr));
    return [clamp.translate((point[0] + inner[0]) / 2, (point[1] + inner[1]) / 2, 0)];
  });
  const feet = FEET.flatMap(([r, z]) =>
    [1, -1].map((side) =>
      slab(r, side === 1 ? z : [-z[1], -z[0]], [-FOOT_HALF_WIDTH, FOOT_HALF_WIDTH]),
    ),
  );
  return merged([...clamps, ...feet]);
}

export function magnetPlaces(): Matrix4[] {
  return Array.from({ length: MAGNET.perHalf }, (_, index) =>
    turned((index + 0.5) * MAGNET.spacing),
  );
}

export function magnetParts(kit: Kit) {
  const body = caseGeometry();
  const clamps = clampGeometry();
  const steel = litByPlasma(kit.finish('magnets', 'magnetSteel'), kit.light, { level: LEAK_LEVEL });
  const dark = litByPlasma(kit.finish('magnets', 'darkSteel'), kit.light, { level: LEAK_LEVEL });
  const places = magnetPlaces();
  return (half: Group) => {
    repeat(half, body, steel, places);
    repeat(half, clamps, dark, places);
  };
}
