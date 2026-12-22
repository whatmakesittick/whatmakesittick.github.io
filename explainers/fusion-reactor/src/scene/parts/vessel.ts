import { BoxGeometry, CylinderGeometry, ExtrudeGeometry } from 'three';
import type { BufferGeometry, Group, Matrix4 } from 'three';
import { roundedRectHole, roundedRectShape } from '@core/scene/geometry/extrude';
import { HALF_SWEEP, MAGNET, PORT, VESSEL, WALL } from '../constants';
import {
  mirrored,
  offset,
  roundCorners,
  sampled,
  quadratic,
  subdivided,
} from '../geometry/profile';
import type { Point } from '../geometry/profile';
import { cutFaces, revolve, stripQuads, sweepLoops } from '../geometry/revolve';
import type { Corner, Quad } from '../geometry/revolve';
import { add, merged, repeat, turned } from './kit';
import type { Kit } from './kit';
import { litByPlasma } from './plasmaLight';

const SEGMENTS = 90;
const CORNER_STEPS = 5;
const LONGEST = 0.11;
const WINDOW_ANGLE = (6 * Math.PI) / 180;
const WEB_EVERY = 5;
const TILE_DEPTH = 0.05;
const TILE_COLUMNS = 90 / (2 * Math.PI);
const RIB_TILE_COLUMNS = 28;
const CUT_PROUD = 0.003;
const DUCT_START = 2.57;
const SHORT_END = 3.32;
const PIPE_END = 3.98;
const PIPE_PORTS = [2, 5] as const;
const FLANGE = { depth: 0.07, proud: 0.1 } as const;
const RIB_PULL: readonly Point[] = [
  [2.26, 0.86],
  [2.45, 0.48],
  [2.452, 0],
];

const thickness = ([r]: Point) => {
  const share = Math.min(1, Math.max(0, (r - 1.3) / 1.1));
  return VESSEL.wallInboard + (VESSEL.wallOutboard - VESSEL.wallInboard) * share;
};

const outerWall = mirrored(
  subdivided(roundCorners(VESSEL.outline, VESSEL.corners, CORNER_STEPS), LONGEST),
);
const innerWall = offset(outerWall, thickness);
export const tileWall = mirrored(
  subdivided(roundCorners(WALL.outline, WALL.corners, CORNER_STEPS), 0.16),
);

const atPort = (phi: number) =>
  phi > MAGNET.spacing / 2 &&
  phi < HALF_SWEEP - MAGNET.spacing / 2 &&
  Math.abs(phi - Math.round(phi / MAGNET.spacing) * MAGNET.spacing) < WINDOW_ANGLE;
const inWindow = (z: number, r: number) => r > DUCT_START - 0.12 && Math.abs(z) < PORT.halfHeight;

function skin(profile: readonly Point[]): BufferGeometry {
  return revolve(profile, {
    from: 0,
    to: HALF_SWEEP,
    segments: SEGMENTS,
    skip: (phi, z, r) => atPort(phi) && inWindow(z, r),
  });
}

interface Duct {
  readonly from: number;
  readonly to: number;
  readonly halfHeight: number;
  readonly halfWidth: number;
  readonly radius: number;
}

function plate(duct: Duct, grow: number, span: readonly [number, number], hole: number) {
  const outline = (by: number) => ({
    minA: -duct.halfWidth - by,
    maxA: duct.halfWidth + by,
    minB: -duct.halfHeight - by,
    maxB: duct.halfHeight + by,
  });
  const shape = roundedRectShape(outline(grow), duct.radius + grow);
  if (hole < Infinity) shape.holes.push(roundedRectHole(outline(-hole), duct.radius - hole));
  return new ExtrudeGeometry(shape, {
    depth: span[1] - span[0],
    bevelEnabled: false,
    curveSegments: 5,
  })
    .rotateY(Math.PI / 2)
    .translate(span[0], 0, 0);
}

const tube = (duct: Duct): BufferGeometry[] => [
  plate(duct, PORT.wall, [duct.from, duct.to], 0),
  plate(duct, PORT.wall + FLANGE.proud * 0.7, [duct.to - FLANGE.depth, duct.to], 0),
  plate(duct, 0, [duct.to - 0.12, duct.to - 0.07], Infinity),
];

const MIDPLANE: Duct = {
  from: DUCT_START,
  to: SHORT_END,
  halfHeight: PORT.halfHeight,
  halfWidth: PORT.halfWidth,
  radius: 0.14,
};

const tiltedDuct: Duct = {
  from: 0.1,
  to: 1.12,
  halfHeight: PORT.tiltedHalfHeight,
  halfWidth: PORT.tiltedHalfWidth,
  radius: 0.07,
};

function ductGeometry(): BufferGeometry {
  const [r, z] = PORT.tiltedStart;
  const tilted = ([1, -1] as const).flatMap((up) =>
    tube(tiltedDuct).map((part) => part.rotateZ(up * PORT.tilt).translate(r, up * z, 0)),
  );
  return merged([...tube(MIDPLANE), ...tilted]);
}

function pipesGeometry(): BufferGeometry {
  const { halfHeight } = PORT;
  const spots = [-0.6, -0.2, 0.2, 0.6].flatMap((level) =>
    [-0.11, 0.11].map((side) => [level * halfHeight * 1.2, side] as const),
  );
  return merged(
    spots.flatMap(([y, side]) => [
      new CylinderGeometry(0.062, 0.062, PIPE_END - SHORT_END + 0.1, 12)
        .rotateZ(Math.PI / 2)
        .translate((PIPE_END + SHORT_END - 0.1) / 2, y, side),
      new CylinderGeometry(0.088, 0.088, 0.05, 12)
        .rotateZ(Math.PI / 2)
        .translate(PIPE_END - 0.03, y, side),
    ]),
  );
}

function boltGeometry(): BufferGeometry {
  const { halfHeight, halfWidth } = PORT;
  const reach = PORT.wall + FLANGE.proud * 0.35;
  const levels = Array.from({ length: 6 }, (_, index) => (index / 2.5 - 1) * halfHeight * 0.86);
  const spots = [
    ...levels.flatMap((y) => [1, -1].map((side) => [y, side * (halfWidth + reach)] as const)),
    ...[1, -1].flatMap((end) => [0.1, -0.1].map((z) => [end * (halfHeight + reach), z] as const)),
  ];
  return merged(
    spots.map(([y, z]) => new BoxGeometry(0.03, 0.04, 0.04).translate(SHORT_END + 0.01, y, z)),
  );
}

function ribGeometry(): BufferGeometry {
  const [start, pull, belly] = RIB_PULL;
  const front = mirrored(
    sampled(9, (t) => quadratic(start ?? [0, 0], pull ?? [0, 0], belly ?? [0, 0], t)).reverse(),
  );
  const loops = front.map(([r, z]): Corner[] => {
    const { ribHalfWidth: w, ribDepth } = WALL;
    return [
      [r, z, -w],
      [r + ribDepth, z, -w],
      [r + ribDepth, z, w],
      [r, z, w],
    ];
  });
  return sweepLoops(loops, false);
}

export function vesselParts(kit: Kit) {
  const { light } = kit;
  const steel = litByPlasma(kit.finish('vessel', 'vessel'), light, { level: 0.5 });
  const duct = litByPlasma(kit.finish('ports', 'portSteel'), light, { level: 0.55 });
  const brass = litByPlasma(kit.finish('vessel', 'brass'), light, { level: 0.9 });
  const tiles = litByPlasma(kit.finish('wall', 'tungsten'), light, {
    level: 1,
    tileColumns: TILE_COLUMNS,
  });
  const ribTiles = litByPlasma(kit.finish('wall', 'tungsten').clone(), light, {
    level: 1,
    tileColumns: RIB_TILE_COLUMNS,
  });
  const outerSkinInside = offset(outerWall, () => VESSEL.skin);
  const innerSkinInside = offset(outerWall, (point) => thickness(point) - VESSEL.skin);
  const webs = stripQuads(outerSkinInside, innerSkinInside).filter(
    (_, index) => index % WEB_EVERY === 0,
  );
  const cuts = cutFaces(
    [
      ...stripQuads(outerWall, outerSkinInside),
      ...stripQuads(innerSkinInside, innerWall),
      ...webs.map((quad): Quad => {
        const near = (a: Point, b: Point): Point => [
          a[0] + (b[0] - a[0]) * 0.3,
          a[1] + (b[1] - a[1]) * 0.3,
        ];
        return [quad[0], quad[1], near(quad[1], quad[2]), near(quad[0], quad[3])];
      }),
    ],
    CUT_PROUD,
  );
  const filling = cutFaces(stripQuads(outerWall, innerWall));
  const tileCut = cutFaces(
    stripQuads(
      tileWall,
      offset(tileWall, () => -TILE_DEPTH),
    ),
  );
  const shell = skin(outerWall);
  const lining = skin(innerWall);
  const liningSteel = litByPlasma(kit.finish('vessel', 'chamber'), light, {
    level: 0.3,
    inner: true,
  });
  const wall = revolve(tileWall, { from: 0, to: HALF_SWEEP, segments: SEGMENTS });
  const ducts = ductGeometry();
  const rib = ribGeometry();
  const ribs = Array.from({ length: MAGNET.perHalf }, (_, index) =>
    [1, -1].map((side) => turned((index + 0.5) * MAGNET.spacing + (side * WALL.ribOffset) / 2.6)),
  ).flat();
  const bolts = boltGeometry();
  const pipes = pipesGeometry();
  const portPlaces = Array.from({ length: MAGNET.perHalf - 1 }, (_, index): Matrix4 =>
    turned((index + 1) * MAGNET.spacing),
  );
  const pipePlaces = portPlaces.filter((_, index) => PIPE_PORTS.some((port) => port === index));
  return (half: Group) => {
    add(half, shell, steel);
    add(half, lining, liningSteel);
    add(half, cuts, brass);
    add(half, filling, kit.finish('vessel', 'filling'));
    add(half, wall, tiles);
    add(half, tileCut, tiles);
    repeat(half, ducts, duct, portPlaces);
    repeat(half, rib, ribTiles, ribs);
    repeat(half, bolts, kit.finish('ports', 'brass'), portPlaces);
    repeat(half, pipes, kit.finish('ports', 'magnetPlate'), pipePlaces);
  };
}
