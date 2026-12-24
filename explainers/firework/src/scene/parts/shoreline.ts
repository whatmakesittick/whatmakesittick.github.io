import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  LatheGeometry,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { BufferGeometry } from 'three';
import { seededRandom } from '@core/random';
import type { Point } from '../../ids';
import { JETTY, REAL_SIZE, TUBE } from '../../model/geometry';
import { FINISH } from '../finishes';
import { merged } from '../geometry/merge';
import { part } from './context';
import type { PartContext } from './context';
import { glowSprite } from './material';

interface Mooring {
  readonly at: Point;
  readonly turn: number;
}

const MOORINGS: readonly Mooring[] = [
  { at: [-31, 0, 318], turn: 0.5 },
  { at: [24, 0, 296], turn: -0.35 },
  { at: [58, 0, 208], turn: 2.6 },
];
const LAMP: Point = [1.2, 2.35, 0];
const LAMP_GLOW = 4.2;
const DECK = { y: 0.95, width: 2.6, thickness: 0.14 } as const;
const SIDES = [-1, 1] as const;
const PIER_GAP = 5;
const PLANK = 0.25;
const RAIL = { height: 1.02, gap: 2.5, wire: 0.07 } as const;
const RAFT = { size: 7, height: 0.7 } as const;
const COAT = [0, 0.6, 0.23, 0.6, 0.2, 0.78, 0.165, 1, 0.2, 1.2, 0.19, 1.42, 0.07, 1.49, 0, 1.5];

function block(size: Point, at: Point): BufferGeometry {
  return new BoxGeometry(...size).translate(...at);
}

function post(radius: number, from: number, to: number, x: number, z: number): BufferGeometry {
  return new CylinderGeometry(radius, radius, to - from, 7).translate(x, (from + to) / 2, z);
}

function boatShape(): BufferGeometry {
  const hull = new SphereGeometry(1, 20, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const ribs = [-1.3, 0.1, 1.5].flatMap((x) => SIDES.map((z) => post(0.05, 0.5, 1.95, x, z * 0.7)));
  return merged([
    hull.scale(4, 0.75, 1.05).translate(0, 0.62, 0),
    block([7.5, 0.1, 1.9], [0, 0.6, 0]),
    block([3.6, 0.1, 1.9], [0.1, 2, 0]),
    ...ribs,
  ]);
}

export function lampPlaces(): readonly Point[] {
  return MOORINGS.map(({ at, turn }) => {
    const [x, y, z] = LAMP;
    return [at[0] + Math.cos(turn) * x, y, at[2] - Math.sin(turn) * x + z];
  });
}

function jettyShape(): BufferGeometry {
  const { from, to } = JETTY;
  const length = to - from;
  const row = (gap: number, make: (z: number) => BufferGeometry) =>
    Array.from({ length: Math.floor(length / gap) }, (_, index) =>
      make(from + (index + 0.5) * gap),
    );
  const random = seededRandom(17);
  const plank = (z: number) =>
    block([DECK.width + 0.2 + random() * 0.12, DECK.thickness, PLANK - 0.035], [0, 0, 0])
      .rotateX((random() - 0.5) * 0.05)
      .translate(0, DECK.y, z);
  const rail = (height: number, wide: number, long: number, x: number, z: number) =>
    block([wide, RAIL.wire, long], [x, DECK.y + height, z]);
  const sides = SIDES.flatMap((side) => {
    const x = (side * DECK.width) / 2;
    return [
      ...row(PIER_GAP, (z) => post(0.13, -2, DECK.y, x, z)),
      ...row(RAIL.gap, (z) => post(0.045, DECK.y, DECK.y + RAIL.height, x, z)),
      ...[0.5, RAIL.height].map((height) => rail(height, RAIL.wire, length, x, (from + to) / 2)),
    ];
  });
  return merged([
    ...row(PLANK, plank),
    ...sides,
    rail(0.5, DECK.width, RAIL.wire, 0, from),
    rail(RAIL.height, DECK.width, RAIL.wire, 0, from),
  ]);
}

function limb(from: Point, to: Point, radius: number): BufferGeometry {
  const along = new Vector3(...to).sub(new Vector3(...from));
  const length = along.length();
  return new CylinderGeometry(radius, radius * 0.8, length, 8)
    .translate(0, -length / 2, 0)
    .rotateX(-Math.PI / 2)
    .lookAt(along)
    .translate(...from);
}

function person(points: boolean): BufferGeometry {
  const coat = Array.from(
    { length: COAT.length / 2 },
    (_, index) => new Vector2(COAT[index * 2], COAT[index * 2 + 1]),
  );
  return merged([
    new LatheGeometry(coat, 14).scale(1, 1, 0.68),
    new SphereGeometry(0.112, 12, 10).scale(0.92, 1.12, 1).translate(0, 1.63, 0.015),
    limb([-0.085, 0.66, 0], [-0.09, 0, 0], 0.07),
    limb([0.085, 0.66, 0], [0.1, 0, 0], 0.07),
    limb([-0.19, 1.38, 0], [-0.25, 0.85, 0.05], 0.05),
    limb([0.18, 1.4, 0], points ? [0.34, 1.74, -0.36] : [0.24, 0.85, 0.04], 0.05),
  ]);
}

function raftShape(): BufferGeometry {
  const deck = RAFT.height / 2;
  const tubes = [-1.6, -0.8, 0, 0.8, 1.6].map((x) =>
    post(0.11, deck, deck + TUBE.length * REAL_SIZE, x, 0),
  );
  return merged([block([RAFT.size, RAFT.height, RAFT.size], [0, 0.1, 0]), ...tubes]);
}

export function buildShoreline(context: PartContext): Group {
  const root = new Group();
  const boat = boatShape();
  lampPlaces().forEach((place, index) => {
    const { at, turn } = MOORINGS[index];
    const drawn = part(context, 'backdrop', boat, FINISH.boat);
    drawn.position.set(...at);
    drawn.rotation.y = turn;
    const glow = glowSprite(context, 'backdrop', '#ffb35c', LAMP_GLOW);
    glow.position.set(...place);
    root.add(drawn, glow);
  });
  [true, false].forEach((points) => {
    const drawn = part(context, 'backdrop', person(points), FINISH.cloth);
    drawn.position.set(points ? 0.42 : -0.38, DECK.y + DECK.thickness / 2, JETTY.from + 1.1);
    drawn.scale.setScalar(points ? 1 : 0.95);
    root.add(drawn);
  });
  root.add(
    part(context, 'backdrop', jettyShape(), FINISH.timber),
    part(context, 'backdrop', raftShape(), FINISH.timber),
  );
  return root;
}
