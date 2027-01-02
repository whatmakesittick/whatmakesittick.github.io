import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Matrix4,
  Shape,
  ExtrudeGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { QUARTER_TURN } from '@core/math';
import { seededRandom } from '@core/random';
import type { LandAt } from '../../geometry/land';
import { besideRoad } from '../../geometry/road';

const TONES = {
  siding: '#e4e2da',
  roof: '#6b655f',
  glass: '#2b3038',
  barn: '#7d3327',
  post: '#8a7a66',
  rail: '#9a9c9a',
  reflector: '#e9e5d4',
  pole: '#6e5b47',
  tank: '#b9bcbd',
} as const;
type Tone = keyof typeof TONES;

function toned(geometry: BufferGeometry, tone: Tone, place: Matrix4): BufferGeometry {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry;
  plain.applyMatrix4(place);
  plain.deleteAttribute('uv');
  const count = plain.getAttribute('position').count;
  const color = new Color(TONES[tone]).toArray();
  plain.setAttribute(
    'color',
    new BufferAttribute(
      Float32Array.from({ length: count * 3 }, (_, at) => color[at % 3]),
      3,
    ),
  );
  return plain;
}

const at = (x: number, y: number, z: number, turn = 0) =>
  new Matrix4().makeRotationY(turn).setPosition(x, y, z);

function gabled(
  wide: number,
  deep: number,
  wall: number,
  ridge: number,
  tone: Tone,
  place: Matrix4,
): BufferGeometry[] {
  const gable = new Shape()
    .moveTo(-wide / 2, 0)
    .lineTo(wide / 2, 0)
    .lineTo(wide / 2, wall)
    .lineTo(0, ridge)
    .lineTo(-wide / 2, wall);
  const body = new ExtrudeGeometry(gable, { depth: deep, bevelEnabled: false });
  body.translate(0, 0, -deep / 2);
  const slope = Math.atan2(ridge - wall, wide / 2);
  const long = wide / 2 / Math.cos(slope) + 0.5;
  const roofs = [-1, 1].map((side) => {
    const sheet = new BoxGeometry(long, 0.18, deep + 0.9);
    sheet.rotateZ(-side * slope);
    sheet.translate((side * wide) / 4 + side * 0.1, (wall + ridge) / 2 + 0.06, 0);
    return toned(sheet, 'roof', place);
  });
  return [toned(body, tone, place), ...roofs];
}

export const FARM = { x: 112, z: 792, turn: 0.2 } as const;
const YARD = new Matrix4().makeRotationY(FARM.turn);

type InYard = (x: number, z: number, turn?: number) => Matrix4;

function yardOn(landAt: LandAt): InYard {
  return (x, z, turn = 0) => inYard(landAt, x, z, turn);
}

function inYard(landAt: LandAt, x: number, z: number, turn: number): Matrix4 {
  const spot = new Vector3(x, 0, z).applyMatrix4(YARD);
  const [east, south] = [FARM.x + spot.x, FARM.z + spot.z];
  return at(east, landAt(east, south) - 0.1, south, FARM.turn + turn);
}

const PANES = [
  [-2.6, 1.6],
  [2.6, 1.6],
  [-2.6, 4.4],
  [0, 4.4],
  [2.6, 4.4],
] as const;

function house(inYard: InYard): BufferGeometry[] {
  const place = inYard(0, 0);
  const panes = PANES.map(([x, y]) => {
    const pane = new BoxGeometry(1, 1.5, 0.12);
    pane.translate(x, y, 5.04);
    return toned(pane, 'glass', place);
  });
  const sides = [-3, 0, 3].map((z) => {
    const pane = new BoxGeometry(0.12, 1.5, 1);
    pane.translate(-4.05, 1.7, z);
    return toned(pane, 'glass', place);
  });
  const chimney = new BoxGeometry(0.8, 2.4, 0.8);
  chimney.translate(1.2, 8.2, -2);
  return [
    ...gabled(8, 10, 5.6, 8.2, 'siding', place),
    ...gabled(5, 6, 2.7, 4, 'siding', inYard(6, -1, QUARTER_TURN)),
    ...panes,
    ...sides,
    toned(chimney, 'barn', place),
  ];
}

function yard(inYard: InYard): BufferGeometry[] {
  const bin = new CylinderGeometry(3, 3, 6, 18);
  bin.translate(0, 3, 0);
  const lid = new CylinderGeometry(0.3, 3.2, 1.6, 18);
  lid.translate(0, 6.8, 0);
  return [
    ...gabled(11, 17, 5, 9, 'barn', inYard(-27, -14, QUARTER_TURN * 0.96)),
    ...gabled(7, 12, 3, 4.6, 'siding', inYard(-13, -24)),
    toned(bin, 'tank', inYard(-40, 2)),
    toned(lid, 'tank', inYard(-40, 2)),
  ];
}

export interface WireRun {
  readonly from: Vector3;
  readonly to: Vector3;
  readonly thick: number;
  readonly sag: number;
}

const FENCE = { offs: [23, -25], from: 2400, to: -300, gap: 5.2, high: 1.25 } as const;
const WIRES_Y = [0.4, 0.7, 0.98, 1.2] as const;
const POLES = { off: -33, from: 2700, to: -1500, gap: 92, high: 10.5 } as const;
const ARM = [-1.1, 0.25, 1.1] as const;
const LOW_ARM = { y: 2.1, wide: 1.8, xs: [-0.78, 0.78] } as const;
const MARKERS = { off: 7.1, from: 2380, to: -700, gap: 120, high: 1.25 } as const;

function spots(from: number, to: number, gap: number): number[] {
  return Array.from({ length: Math.floor((from - to) / gap) }, (_, index) => from - index * gap);
}

interface Line {
  readonly posts: BufferGeometry[];
  readonly wires: WireRun[];
}

function alongRoad(landAt: LandAt, off: number, zs: readonly number[]): Vector3[] {
  return zs.map((along) => {
    const [x, z] = besideRoad(along, off);
    return new Vector3(x, landAt(x, z), z);
  });
}

function fence(landAt: LandAt, off: number, random: () => number): Line {
  const rows = alongRoad(landAt, off, spots(FENCE.from, FENCE.to, FENCE.gap));
  const posts = rows.map((spot, index) => {
    const stout = index % 8 === 0;
    const post = new CylinderGeometry(stout ? 0.075 : 0.04, stout ? 0.085 : 0.05, 1.5, 5, 1);
    post.rotateX((random() - 0.5) * 0.12).rotateZ((random() - 0.5) * 0.14);
    return toned(post, 'post', at(spot.x, spot.y + 0.58, spot.z));
  });
  const wires = rows.slice(1).flatMap((spot, index) =>
    WIRES_Y.map((y) => ({
      from: rows[index].clone().setY(rows[index].y + y),
      to: spot.clone().setY(spot.y + y),
      thick: 0.005,
      sag: 0.012,
    })),
  );
  return { posts, wires };
}

function poles(landAt: LandAt, random: () => number): Line {
  const rows = alongRoad(landAt, POLES.off, spots(POLES.from, POLES.to, POLES.gap));
  const posts = rows.flatMap((spot) => {
    const pole = new CylinderGeometry(0.11, 0.17, POLES.high + 1, 7, 1);
    pole.rotateZ((random() - 0.5) * 0.035);
    const arm = new BoxGeometry(2.5, 0.12, 0.1);
    const pinAt = (x: number, y: number) => {
      const pin = new CylinderGeometry(0.045, 0.06, 0.25, 5, 1);
      pin.translate(x, 0.18, 0);
      return toned(pin, 'tank', at(spot.x, spot.y + y, spot.z));
    };
    const braces = [-1, 1].map((side) => {
      const brace = new BoxGeometry(0.95, 0.04, 0.04);
      brace.rotateZ(side * 0.72).translate(side * 0.42, -0.34, 0.07);
      return toned(brace, 'pole', at(spot.x, spot.y + POLES.high - 0.4, spot.z));
    });
    const low = new BoxGeometry(LOW_ARM.wide, 0.11, 0.09);
    const pins = [
      ...ARM.map((x) => pinAt(x, POLES.high - 0.35)),
      ...LOW_ARM.xs.map((x) => pinAt(x, POLES.high - LOW_ARM.y)),
      ...braces,
      toned(low, 'pole', at(spot.x, spot.y + POLES.high - LOW_ARM.y, spot.z)),
    ];
    return [
      toned(pole, 'pole', at(spot.x, spot.y + POLES.high / 2 - 0.5, spot.z)),
      toned(arm, 'pole', at(spot.x, spot.y + POLES.high - 0.4, spot.z)),
      ...pins,
    ];
  });
  const hung = [
    ...ARM.map((x) => [x, POLES.high - 0.1, 0.9] as const),
    ...LOW_ARM.xs.map((x) => [x, POLES.high - LOW_ARM.y + 0.25, 1.15] as const),
  ];
  const wires = rows.slice(1).flatMap((spot, index) =>
    hung.map(([x, y, sag]) => ({
      from: new Vector3(rows[index].x + x, rows[index].y + y, rows[index].z),
      to: new Vector3(spot.x + x, spot.y + y, spot.z),
      thick: 0.014,
      sag,
    })),
  );
  return { posts, wires };
}

function markers(landAt: LandAt): BufferGeometry[] {
  const { off, from, to, gap, high } = MARKERS;
  return [-off, off].flatMap((side) =>
    alongRoad(landAt, side, spots(from, to, gap)).flatMap((spot) => {
      const rail = new BoxGeometry(0.07, high + 0.3, 0.03);
      const glint = new BoxGeometry(0.085, 0.11, 0.05);
      return [
        toned(rail, 'rail', at(spot.x, spot.y + high / 2 - 0.15, spot.z)),
        toned(glint, 'reflector', at(spot.x, spot.y + high - 0.12, spot.z)),
      ];
    }),
  );
}

const SEED = 19;

export function buildFarm(landAt: LandAt): { things: BufferGeometry; wires: BufferGeometry } {
  const random = seededRandom(SEED);
  const inYard = yardOn(landAt);
  const lines = [...FENCE.offs.map((off) => fence(landAt, off, random)), poles(landAt, random)];
  const things = mergeGeometries([
    ...house(inYard),
    ...yard(inYard),
    ...markers(landAt),
    ...lines.flatMap(({ posts }) => posts),
  ]);
  return { things, wires: wireGeometry(lines.flatMap(({ wires }) => wires)) };
}

function wireGeometry(runs: readonly WireRun[]): BufferGeometry {
  const places: number[] = [];
  const along: number[] = [];
  const sides: number[] = [];
  const thicks: number[] = [];
  const faces: number[] = [];
  const spot = new Vector3();
  runs.forEach(({ from, to, thick, sag }) => {
    const pieces = sag > 0.1 ? 6 : 1;
    const way = to.clone().sub(from);
    for (let piece = 0; piece <= pieces; piece += 1) {
      const share = piece / pieces;
      spot.lerpVectors(from, to, share);
      spot.y -= sag * 4 * share * (1 - share);
      const drop = (sag * 4 * (2 * share - 1)) / 1;
      const first = places.length / 3;
      [-1, 1].forEach((side) => {
        places.push(spot.x, spot.y, spot.z);
        along.push(way.x / pieces, (way.y + drop) / pieces, way.z / pieces);
        sides.push(side);
        thicks.push(thick);
      });
      if (piece < pieces) faces.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
    }
  });
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(new Float32Array(places), 3))
    .setAttribute('aAlong', new BufferAttribute(new Float32Array(along), 3))
    .setAttribute('aSide', new BufferAttribute(new Float32Array(sides), 1))
    .setAttribute('aThick', new BufferAttribute(new Float32Array(thicks), 1))
    .setIndex(faces);
}

const TREES = [
  [14, -16, 12],
  [21, -9, 10],
  [-8, -19, 13],
  [25, 4, 8],
  [-50, -20, 11],
  [-58, -10, 9],
  [9, -23, 9],
] as const;
const LONE_TREES = [
  [-790, -420, 9],
  [-742, -470, 11],
  [-700, -560, 10],
  [-560, -830, 12],
  [-520, -900, 8],
  [1500, 690, 9],
  [1560, 655, 8],
] as const;
const PUFFS = 15;

export function buildTrees(landAt: LandAt): {
  leaves: Float32Array;
  hearts: Float32Array;
  count: number;
} {
  const random = seededRandom(SEED + 1);
  const inYard = yardOn(landAt);
  const standing = [
    ...TREES.map(([x, z, high]) => {
      const { elements } = inYard(x, z);
      return [elements[12], elements[14], high] as const;
    }),
    ...LONE_TREES,
  ];
  const leaves: number[] = [];
  const hearts: number[] = [];
  standing.forEach(([x, z, high]) => {
    const ground = landAt(x, z);
    for (let puff = 0; puff < PUFFS; puff += 1) {
      const turn = random() * Math.PI * 2;
      const up = puff / (PUFFS - 1);
      const out = high * 0.3 * Math.sin(Math.PI * (0.15 + 0.8 * up)) * Math.sqrt(random());
      const size = high * (0.24 - 0.08 * up) * (0.85 + 0.3 * random());
      leaves.push(
        x + Math.cos(turn) * out,
        ground + high * (0.24 + 0.66 * up),
        z + Math.sin(turn) * out,
        size,
      );
      hearts.push(x, ground + high * 0.5, z);
    }
  });
  return {
    leaves: new Float32Array(leaves),
    hearts: new Float32Array(hearts),
    count: leaves.length / 4,
  };
}
