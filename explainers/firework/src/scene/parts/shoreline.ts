import {
  AdditiveBlending,
  BoxGeometry,
  CylinderGeometry,
  Group,
  LatheGeometry,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Vector2,
} from 'three';
import type { BufferGeometry } from 'three';
import { seededRandom } from '@core/random';
import { registered } from '@core/scene/meshes';
import type { Point } from '../../ids';
import { JETTY, REAL_SIZE, TUBE } from '../../model/geometry';
import { FINISH } from '../finishes';
import { merged } from '../geometry/merge';
import { part } from './context';
import type { PartContext } from './context';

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
const PIER_GAP = 5;
const PLANK = 0.25;
const RAIL = { height: 1.02, gap: 2.5, wire: 0.035 } as const;
const RAFT = { size: 7, height: 0.7 } as const;

function block(size: Point, at: Point): BufferGeometry {
  return new BoxGeometry(...size).translate(...at);
}

function post(radius: number, from: number, to: number, x: number, z: number): BufferGeometry {
  return new CylinderGeometry(radius, radius, to - from, 7).translate(x, (from + to) / 2, z);
}

function boatShape(): BufferGeometry {
  const hull = new SphereGeometry(1, 20, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const ribs = [-1.3, 0.1, 1.5].map((x) => post(0.05, 0.5, 1.95, x, 0.7));
  const others = [-1.3, 0.1, 1.5].map((x) => post(0.05, 0.5, 1.95, x, -0.7));
  return merged([
    hull.scale(4, 0.75, 1.05).translate(0, 0.62, 0),
    block([7.5, 0.1, 1.9], [0, 0.6, 0]),
    block([3.6, 0.1, 1.9], [0.1, 2, 0]),
    ...ribs,
    ...others,
  ]);
}

export function lampPlaces(): readonly Point[] {
  return MOORINGS.map(({ at, turn }) => [
    at[0] + Math.cos(turn) * LAMP[0],
    LAMP[1],
    at[2] - Math.sin(turn) * LAMP[0],
  ]);
}

function jettyShape(): BufferGeometry {
  const { from, to } = JETTY;
  const length = to - from;
  const middle = (from + to) / 2;
  const half = DECK.width / 2;
  const piers = Array.from({ length: Math.floor(length / PIER_GAP) + 1 }, (_, index) =>
    [-half, half].map((x) => post(0.13, -2, DECK.y, x, from + 0.4 + index * PIER_GAP)),
  ).flat();
  const posts = Array.from({ length: Math.floor(length / RAIL.gap) }, (_, index) =>
    [-half, half].map((x) =>
      post(0.045, DECK.y, DECK.y + RAIL.height, x, from + 0.2 + index * RAIL.gap),
    ),
  ).flat();
  const rails = [0.5, RAIL.height].flatMap((height) => [
    block([RAIL.wire * 2, RAIL.wire * 2, length], [-half, DECK.y + height, middle]),
    block([RAIL.wire * 2, RAIL.wire * 2, length], [half, DECK.y + height, middle]),
    block([DECK.width, RAIL.wire * 2, RAIL.wire * 2], [0, DECK.y + height, from]),
  ]);
  const random = seededRandom(17);
  const planks = Array.from({ length: Math.floor(length / PLANK) }, (_, index) =>
    new BoxGeometry(DECK.width + 0.2 + random() * 0.12, DECK.thickness, PLANK - 0.035)
      .rotateX((random() - 0.5) * 0.05)
      .rotateZ((random() - 0.5) * 0.012)
      .translate(0, DECK.y, from + (index + 0.5) * PLANK),
  );
  return merged([...planks, ...piers, ...posts, ...rails]);
}

function limb(from: Point, to: Point, radius: number): BufferGeometry {
  const [dx, dy, dz] = to.map((end, axis) => end - from[axis]);
  const length = Math.hypot(dx, dy, dz);
  return new CylinderGeometry(radius * 0.8, radius, length, 8)
    .translate(0, length / 2, 0)
    .rotateX(Math.acos(dy / length))
    .rotateY(Math.atan2(dx, dz))
    .translate(...from);
}

function person(height: number, points: boolean): BufferGeometry {
  const coat = [
    [0.0, 1.5],
    [0.07, 1.49],
    [0.19, 1.42],
    [0.2, 1.2],
    [0.165, 1],
    [0.2, 0.78],
    [0.23, 0.6],
    [0, 0.6],
  ].map(([x, y]) => new Vector2(x, y));
  const arms = points
    ? [
        limb([0.18, 1.4, 0], [0.34, 1.74, -0.36], 0.05),
        limb([-0.19, 1.38, 0], [-0.25, 0.85, 0.05], 0.05),
      ]
    : [
        limb([0.19, 1.38, 0], [0.24, 0.85, 0.04], 0.05),
        limb([-0.19, 1.38, 0], [-0.24, 0.85, 0.04], 0.05),
      ];
  return merged([
    new LatheGeometry(coat.reverse(), 14).scale(1, 1, 0.68),
    new SphereGeometry(0.112, 12, 10).scale(0.92, 1.12, 1).translate(0, 1.63, 0.015),
    limb([-0.085, 0, 0], [-0.08, 0.66, 0], 0.07),
    limb([0.095, 0, 0], [0.08, 0.66, 0], 0.07),
    ...arms,
  ]).scale(height, height, height);
}

export function buildShoreline(context: PartContext): Group {
  const root = new Group();
  const boat = boatShape();
  const lamp = registered(
    context,
    'backdrop',
    new SpriteMaterial({
      map: context.textures.glow,
      color: '#ffb35c',
      blending: AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }),
  );
  lampPlaces().forEach((place, index) => {
    const { at, turn } = MOORINGS[index];
    const drawn = part(context, 'backdrop', boat, FINISH.boat);
    drawn.position.set(...at);
    drawn.rotation.y = turn;
    const glow = new Sprite(lamp);
    glow.position.set(...place);
    glow.scale.setScalar(LAMP_GLOW);
    root.add(drawn, glow);
  });
  const watchers = [person(1, true), person(0.95, false)];
  watchers.forEach((shape, index) => {
    const drawn = part(context, 'backdrop', shape, FINISH.cloth);
    drawn.position.set(index === 0 ? 0.42 : -0.38, DECK.y + DECK.thickness / 2, JETTY.from + 1.1);
    drawn.rotation.y = index === 0 ? 0.12 : -0.16;
    root.add(drawn);
  });
  const length = TUBE.length * REAL_SIZE;
  const raft = merged([
    block([RAFT.size, RAFT.height, RAFT.size], [0, 0.1, 0]),
    ...[-1.6, -0.8, 0, 0.8, 1.6].map((x) =>
      post((TUBE.bore / 2) * REAL_SIZE * 1.4, RAFT.height / 2, RAFT.height / 2 + length, x, 0),
    ),
    block([4.4, 0.08, 0.5], [0, 0.95, 0.2]),
  ]);
  root.add(
    part(context, 'backdrop', jettyShape(), FINISH.timber),
    part(context, 'backdrop', raft, FINISH.timber),
  );
  return root;
}
