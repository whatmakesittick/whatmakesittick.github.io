import type { BufferGeometry } from 'three';
import { FULL_TURN } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { SKINS } from '../finishes';
import type { Skin } from '../finishes';
import { Solids } from '../geometry/solids';
import type { Point } from '../geometry/solids';
import { HOUSE, TOWER, TOWER_AT } from '../shaders/shade';

const SIDES = 40;
const DRUM_SIDES = 28;
const LANTERN = { sides: 12, radius: 1.75, foot: 28.55, sill: 29.1, top: 31.3 } as const;
const RAIL = { radius: 2.95, foot: 28.2, height: 1.05, posts: 16 } as const;

const BODY = [
  [TOWER.base + 0.35, -1],
  [TOWER.base + 0.3, 0.5],
  [TOWER.base, 0.7],
  [5.12, 12.6],
  [5.34, 12.75],
  [5.34, 13.05],
  [5.08, 13.2],
  [4.8, 20.7],
  [5.02, 20.85],
  [5.02, 21.1],
  [4.8, 21.25],
  [4.8, 21.9],
  [5.4, 22.5],
  [5.4, 22.75],
  [5.22, 22.8],
  [5.22, 23.6],
  [5.3, 23.62],
  [5.3, 23.75],
  [4.9, 23.75],
  [4.9, 22.9],
  [TOWER.drum, 22.9],
] as const;

const DRUM = [
  [TOWER.drum + 0.1, 22.9],
  [TOWER.drum, 23.3],
  [TOWER.drum - 0.05, 27.4],
  [3.05, 27.75],
  [3.05, 28.1],
  [0, 28.12],
] as const;

const ROOF = [
  [2.0, 31.25],
  [2.02, 31.4],
  [1.5, 31.95],
  [0.7, 32.35],
  [0.42, 32.45],
  [0.42, 32.75],
  [0.2, 32.95],
  [0.05, 33.1],
  [0.04, 34.1],
] as const;

const round = (turn: number, radius: number, y: number): Point => [
  Math.cos(turn) * radius,
  y,
  Math.sin(turn) * radius,
];

function lantern(solids: Solids): void {
  const { sides, radius, foot, sill, top } = LANTERN;
  solids.turned(
    [
      [radius + 0.08, foot - 0.45],
      [radius + 0.08, sill],
    ],
    sides,
    SKINS.lantern,
  );
  solids.turned(
    [
      [0.2, sill],
      [0.62, sill + 0.35],
      [0.78, (sill + top) / 2],
      [0.62, top - 0.4],
      [0.2, top],
    ],
    14,
    SKINS.lens,
  );
  for (let pane = 0; pane < sides; pane += 1) {
    const [from, to] = [pane, pane + 1].map((side) => (FULL_TURN * side) / sides);
    const middle = (sill + top) / 2;
    solids.rod(round(from, radius, sill), round(from, radius, top), 0.05, SKINS.lantern, 0.05, 4);
    solids.rod(round(from, radius, sill), round(to, radius, middle), 0.03, SKINS.lantern, 0.03, 3);
    solids.rod(round(from, radius, middle), round(to, radius, top), 0.03, SKINS.lantern, 0.03, 3);
    solids.rod(round(to, radius, sill), round(from, radius, middle), 0.03, SKINS.lantern, 0.03, 3);
    solids.rod(round(to, radius, middle), round(from, radius, top), 0.03, SKINS.lantern, 0.03, 3);
  }
  solids.turned(ROOF, 16, SKINS.dome);
  solids.rod([-0.55, 33.75, 0], [0.55, 33.75, 0], 0.035, SKINS.dome, 0.035, 3);
  solids.rod([0, 33.75, -0.55], [0, 33.75, 0.55], 0.035, SKINS.dome, 0.035, 3);
}

function railing(solids: Solids): void {
  const { radius, foot, height, posts } = RAIL;
  for (let post = 0; post < posts; post += 1) {
    const [from, to] = [post, post + 1].map((side) => (FULL_TURN * side) / posts);
    solids.rod(
      round(from, radius, foot),
      round(from, radius, foot + height),
      0.035,
      SKINS.lantern,
      0.035,
      3,
    );
    [0.45, 0.75, 1].forEach((share) =>
      solids.rod(
        round(from, radius, foot + height * share),
        round(to, radius, foot + height * share),
        0.03,
        SKINS.lantern,
        0.03,
        3,
      ),
    );
  }
}

const VIEWER_TURN = Math.atan2(-TOWER_AT[2], -TOWER_AT[0]);
const WINDOWS_M = [4.2, 9.2, 15.6, 18.9] as const;

function towerWindows(solids: Solids): void {
  WINDOWS_M.forEach((y) => {
    const radius = TOWER.base + (TOWER.top - TOWER.base) * (y / TOWER.bodyM);
    const turn = VIEWER_TURN - 0.36;
    const at = (aside: number, up: number, out: number): Point => {
      const [x, , z] = round(turn, radius + out, 0);
      return [x - Math.sin(turn) * aside, y + up, z + Math.cos(turn) * aside];
    };
    const pane = (half: number, low: number, high: number, out: number) =>
      [at(-half, low, out), at(half, low, out), at(half, high, out), at(-half, high, out)] as const;
    solids.face(pane(0.62, -0.75, 0.75, 0.03), SKINS.shade);
    solids.face(pane(0.42, -0.55, 0.55, 0.06), SKINS.window);
  });
}

function arch(
  solids: Solids,
  x: number,
  z: number,
  half: number,
  foot: number,
  spring: number,
  skin: Skin,
): void {
  const corners: Point[] = [
    [x, foot, z - half],
    [x, foot, z + half],
  ];
  for (let step = 0; step <= 8; step += 1) {
    const turn = (Math.PI * step) / 8;
    corners.push([x, spring + Math.sin(turn) * half, z + Math.cos(turn) * half]);
  }
  solids.face(corners, skin);
}

function house(solids: Solids): void {
  const [w, d] = HOUSE.half;
  const top = HOUSE.heightM - 0.75;
  solids.box([0, -2, 0], [2 * w + 1.4, 2.35, 2 * d + 1.4], SKINS.plinth);
  solids.box([0, 0, 0], [2 * w, top, 2 * d], SKINS.plaster, SKINS.roof);
  solids.box([0, top - 0.55, 0], [2 * w + 0.36, 0.3, 2 * d + 0.36], SKINS.plaster, SKINS.shade);
  const low = 0.42;
  solids.box([-w + 0.15, top, 0], [0.3, low, 2 * d], SKINS.plaster);
  solids.box([w - 0.15, top, 0], [0.3, low, 2 * d], SKINS.plaster);
  solids.box([0, top, -d + 0.15], [2 * w, low, 0.3], SKINS.plaster);
  solids.box([0, top, d - 0.15], [2 * w, low, 0.3], SKINS.plaster);
  for (let z = -d + 0.45; z < d; z += 1.37)
    [-w, w].forEach((x) =>
      solids.box([x - Math.sign(x) * 0.15, top + low, z], [0.42, 0.26, 0.72], SKINS.plaster),
    );
  for (let x = -w + 0.45; x < w; x += 1.37)
    [-d, d].forEach((z) =>
      solids.box([x, top + low, z - Math.sign(z) * 0.15], [0.72, 0.26, 0.42], SKINS.plaster),
    );
  solids.box([1, top, -1], [7.4, 0.7, 7.4], SKINS.plaster, SKINS.shade);
  for (let bay = 0; bay < 8; bay += 1) {
    const z = -d + 2 + bay * 2.72;
    const door = bay === 3;
    arch(solids, -w - 0.03, z, door ? 0.78 : 0.68, door ? 0.35 : 0.95, 2.75, SKINS.shade);
    arch(solids, -w - 0.07, z, door ? 0.6 : 0.5, door ? 0.35 : 1.1, 2.72, SKINS.window);
  }
}

function lift(solids: Solids): void {
  solids.turned(
    [
      [1.5, -1],
      [1.5, 0.8],
      [1.15, 1],
      [1.12, 10.4],
      [1.3, 10.6],
      [1.3, 10.9],
    ],
    8,
    SKINS.plaster,
  );
  solids.turned(
    [
      [1.3, 10.9],
      [0, 11.5],
    ],
    8,
    SKINS.roof,
  );
}

export function* lighthouse(): Steps<BufferGeometry> {
  const solids = new Solids().from(TOWER_AT);
  solids.turned(BODY, SIDES, SKINS.plaster);
  solids.turned(DRUM, DRUM_SIDES, SKINS.plaster);
  towerWindows(solids);
  yield;
  railing(solids);
  lantern(solids);
  yield;
  solids.from([TOWER_AT[0] - 1.5, TOWER_AT[1], TOWER_AT[2] + 8.6]);
  lift(solids);
  solids.from(
    [TOWER_AT[0] + HOUSE.ahead[0], TOWER_AT[1], TOWER_AT[2] + HOUSE.ahead[1]],
    HOUSE.turn,
  );
  house(solids);
  yield;
  return solids.build();
}

export const LANTERN_AT: Point = [
  TOWER_AT[0],
  TOWER_AT[1] + (LANTERN.sill + LANTERN.top) / 2,
  TOWER_AT[2],
];
