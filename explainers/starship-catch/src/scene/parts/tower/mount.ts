import { LatheGeometry, Vector2 } from 'three';
import type { BufferGeometry } from 'three';
import { FULL_TURN } from '@core/math';
import { extrudePlan, planHole, roundedRectShape } from '@core/scene/geometry/extrude';
import { MOUNT_LOOK } from '../../constants';
import { merged } from '../context';
import { Members, unitBox } from './members';

export interface MountGeometry {
  readonly concrete: BufferGeometry;
  readonly steel: BufferGeometry;
}

const TOP = MOUNT_LOOK.deckTop;
const HALF = MOUNT_LOOK.deckHalf;
const DECK = { bottom: 16.5, hole: 4.6, corner: 0.6, segments: 48 } as const;
const LEG = { inner: 7.4, outer: 11.6, foot: -0.5 } as const;
const RING = [
  [4.3, TOP - 0.05],
  [MOUNT_LOOK.ringRadius, TOP - 0.05],
  [MOUNT_LOOK.ringRadius, TOP + 0.45],
  [4.85, TOP + 0.6],
  [4.3, TOP + 0.6],
  [4.3, TOP - 0.05],
] as const;
const DEFLECTOR = [
  [8.05, -0.3],
  [8, 0.45],
  [6.5, 0.85],
  [2, 1.95],
  [0, 2.2],
] as const;
const CLAMPS = { count: 20, radius: 4.65, top: TOP + 0.95, size: [0.7, 0.6, 0.35] } as const;
const POSTS = 4;
const RAILING = { height: 1.1, pitch: 3, size: 0.07 } as const;

function lathe(points: readonly (readonly [number, number])[], segments: number): BufferGeometry {
  return new LatheGeometry(
    points.map(([r, y]) => new Vector2(r, y)),
    segments,
  );
}

function deck(): BufferGeometry {
  const rect = { minA: -HALF, minB: -HALF, maxA: HALF, maxB: HALF };
  const shape = roundedRectShape(rect, DECK.corner);
  const hole = Array.from({ length: DECK.segments }, (_, i) => {
    const angle = (-i / DECK.segments) * FULL_TURN;
    return { x: DECK.hole * Math.cos(angle), z: DECK.hole * Math.sin(angle) };
  });
  shape.holes.push(planHole(hole));
  return extrudePlan(shape, DECK.bottom, TOP);
}

function concrete(): BufferGeometry {
  const legs = new Members();
  [-1, 1].forEach((x) =>
    [-1, 1].forEach((z) =>
      legs.slab(
        [x * LEG.inner, LEG.foot, z * LEG.inner],
        [x * LEG.outer, DECK.bottom, z * LEG.outer],
      ),
    ),
  );
  return merged([deck(), legs.merge(unitBox())]);
}

function frame(m: Members): void {
  const edge = HALF + 0.15;
  [-1, 1].forEach((sign) => {
    [DECK.bottom - 0.1, TOP - 0.35].forEach((y) => {
      m.slab([sign * (HALF - 0.2), y, -edge], [sign * edge, y + 0.5, edge]);
      m.slab([-edge, y, sign * (HALF - 0.2)], [edge, y + 0.5, sign * edge]);
    });
    for (let i = 1; i < POSTS * 2; i += 1) {
      const along = -HALF + (i * HALF) / POSTS;
      m.slab([sign * (HALF - 0.1), DECK.bottom, along - 0.25], [sign * edge, TOP, along + 0.25]);
      m.slab([along - 0.25, DECK.bottom, sign * (HALF - 0.1)], [along + 0.25, TOP, sign * edge]);
    }
    [-1, 1].forEach((other) => {
      [LEG.inner, LEG.outer].forEach((a) =>
        [LEG.inner, LEG.outer].forEach((b) => {
          const [x, z] = [sign * a, other * b];
          m.slab([x - 0.3, LEG.foot, z - 0.3], [x + 0.3, DECK.bottom, z + 0.3]);
        }),
      );
    });
  });
}

function railing(m: Members): void {
  const edge = HALF - 0.4;
  const count = Math.round((2 * edge) / RAILING.pitch);
  const top = TOP + RAILING.height;
  [-1, 1].forEach((sign) => {
    for (let i = 0; i <= count; i += 1) {
      const along = -edge + (i * 2 * edge) / count;
      m.bar([sign * edge, TOP, along], [sign * edge, top, along], RAILING.size);
      m.bar([along, TOP, sign * edge], [along, top, sign * edge], RAILING.size);
    }
    m.bar([sign * edge, top, -edge], [sign * edge, top, edge], RAILING.size);
    m.bar([-edge, top, sign * edge], [edge, top, sign * edge], RAILING.size);
  });
}

function steel(): BufferGeometry {
  const m = new Members();
  frame(m);
  railing(m);
  for (let i = 0; i < CLAMPS.count; i += 1) {
    const angle = (i / CLAMPS.count) * FULL_TURN;
    const [radial, tangent, height] = CLAMPS.size;
    const centre = [
      Math.cos(angle) * CLAMPS.radius,
      CLAMPS.top - height,
      Math.sin(angle) * CLAMPS.radius,
    ] as const;
    m.turned(centre, [radial, height, tangent], -angle);
  }
  m.slab([-10.2, TOP, -1.6], [-7.6, TOP + 0.9, 1.6]);
  return merged([m.merge(unitBox()), lathe(RING, DECK.segments), lathe(DEFLECTOR, DECK.segments)]);
}

export function mountGeometry(): MountGeometry {
  return { concrete: concrete(), steel: steel() };
}
