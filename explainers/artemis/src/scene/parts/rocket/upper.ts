import type { BufferGeometry } from 'three';
import type { AssemblyState } from '../../../ids';
import { FULL_MASS } from '../../../model/mass';
import { UPPER } from '../../../model/scale';
import { ROCKET } from '../../../theme';
import { CORE_CUT } from '../../constants';
import { FINISHES } from '../../finishes';
import { band, checker, paintedSheet, streaks, wormAcross } from '../../geometry/paint';
import type { Sheet } from '../../geometry/paint';
import { domeOf, edges, gridded, inset } from '../../geometry/interior';
import { around, joined, lathe, rod, tinted } from '../../geometry/solids';
import type { Profile } from '../../geometry/solids';
import { INSIDE } from '../../shaders/inside';
import { PAINT } from '../../shaders/skin';
import type { PartContext } from '../context';
import { HYDROGEN_TONES, OXYGEN_TONES, buildLiquid } from './liquid';
import { Opening } from './opening';
import type { Piece } from './pieces';

const { radius: R, ring, ringRadius } = UPPER;
const TANK = { from: 70.6, to: 76.2 } as const;
const SMALL = { from: 67.5, to: 70, radius: 1.62 } as const;
const BELL = { from: 64.2, to: 66.6, radius: 1.07 } as const;

function paintRing(sheet: Sheet): void {
  band(sheet, sheet.bottom, sheet.top, ROCKET.white);
  streaks(sheet, [sheet.bottom, sheet.top], 60, ['#e2dfd7', '#f6f4ef'], 31);
  band(sheet, sheet.bottom, sheet.bottom + 0.07, '#8d8a83');
  band(sheet, sheet.top - 0.07, sheet.top, '#8d8a83');
  wormAcross(sheet, [0.4, 77.15], 3.6);
  checker(sheet, [4.4, 77.15], 0.6);
  checker(sheet, [-5, 77.15], 0.6);
}

const MAIN: Profile = [
  [TANK.from - 0.75, 0.9],
  [TANK.from - 0.6, 1.5],
  [TANK.from - 0.25, 2.2],
  [TANK.from, R],
  [TANK.to - 0.1, R],
];

const LOWER: Profile = [
  [SMALL.from - 0.45, 0.5],
  [SMALL.from - 0.2, 1.2],
  [SMALL.from + 0.1, SMALL.radius],
  [SMALL.to - 0.7, SMALL.radius],
  [SMALL.to - 0.3, 1.25],
  [SMALL.to, 0.5],
];

function tanksGeometry(from: number, to: number): BufferGeometry {
  const hoops = [71.9, 73.4, 74.9].map((at) =>
    tinted(
      lathe(
        [
          [at - 0.05, R],
          [at - 0.03, R + 0.03],
          [at + 0.03, R + 0.03],
          [at + 0.05, R],
        ],
        { from, to },
      ),
      '#cfc2a8',
    ),
  );
  return joined([
    tinted(lathe(MAIN, { from, to }), '#e9ddc6'),
    tinted(lathe(LOWER, { from, to, segments: 48 }), '#d9d6cf'),
    ...hoops,
  ]);
}

function restGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [bellGeometry()];
  const add = (geometry: BufferGeometry, color: string) => parts.push(tinted(geometry, color));
  add(
    lathe([
      [TANK.to - 0.1, R],
      [TANK.to, ringRadius - 0.05],
      [ring[0], ringRadius],
    ]),
    '#dcd7cb',
  );
  for (let strut = 0; strut < 12; strut += 1) {
    const turn = (strut * Math.PI) / 6;
    [-0.26, 0.26].forEach((lean) =>
      add(
        rod(
          around(SMALL.radius, turn, SMALL.to - 1),
          around(R - 0.06, turn + lean, TANK.from + 0.1),
          0.05,
          6,
        ),
        '#54575d',
      ),
    );
  }
  [0.7, 2.6, 4.4].forEach((turn, index) =>
    add(
      lathe(
        [
          [-0.42, 0],
          [-0.3, 0.3],
          [0, 0.42],
          [0.3, 0.3],
          [0.42, 0],
        ],
        { segments: 18 },
      ).translate(...around(1.25, turn, SMALL.from - 0.55 - index * 0.04)),
      index === 1 ? '#c8a45c' : '#b9b6b0',
    ),
  );
  return joined(parts);
}

function bellGeometry(): BufferGeometry {
  const { from, to, radius } = BELL;
  const shape = [
    [from, radius],
    [from + 0.06, radius],
    [from + 0.9, radius * 0.78],
    [from + 1.6, radius * 0.5],
    [from + 2.05, 0.24],
    [to - 0.2, 0.14],
    [to, 0.3],
  ] as const;
  return joined([
    tinted(lathe(shape, { segments: 40 }), '#3b3a3d'),
    tinted(
      lathe(
        shape.slice(0, 6).map(([along, r]) => [along, r - 0.03] as const),
        { segments: 40, inside: true },
      ),
      '#26231f',
    ),
    tinted(rod([0.35, to - 0.4, 0], [0.3, to + 0.7, 0.1], 0.2, 10), '#a9a59f'),
    tinted(rod([-0.3, to - 0.3, 0.1], [-0.3, to + 0.7, 0], 0.16, 10), '#bdb8af'),
  ]);
}

const WALL = 0.16;

function insideGeometry(): BufferGeometry {
  const main = inset(MAIN, WALL);
  const lower = inset(LOWER, WALL);
  const roof = {
    rim: TANK.to - 1,
    tip: TANK.to - 0.15,
    radius: R - WALL,
    thick: 0.12,
    color: '#cfcabd',
    edge: ROCKET.cutEdge,
  };
  return joined([
    gridded(main.slice(3), CORE_CUT, '#c3cdd0'),
    gridded(main.slice(0, 4), CORE_CUT, '#c3cdd0'),
    edges(MAIN, main, CORE_CUT, ROCKET.cutEdge),
    gridded(lower, CORE_CUT, '#b9c4d2'),
    edges(LOWER, lower, CORE_CUT, ROCKET.cutEdge),
    domeOf(roof, CORE_CUT),
  ]);
}

export interface UpperBody {
  show(open: number): void;
  setState(state: AssemblyState, open: number): void;
}

export function buildUpper(context: PartContext, piece: Piece): UpperBody {
  const { group, skins, pivot } = piece;
  const map = context.tracker.track(
    paintedSheet(
      { bottom: ring[0], top: ring[1], radius: ringRadius, width: 1024, height: 128 },
      paintRing,
    ),
  );
  const collar = skins.mesh(
    'upperStage',
    lathe(
      [
        [ring[0], ringRadius],
        [ring[1] - 0.12, ringRadius],
        [ring[1], ringRadius - 0.12],
      ],
      { map: ring },
    ).translate(0, -pivot, 0),
    { ...FINISHES.paint, map },
    PAINT,
  );
  group.add(collar);
  const opening = new Opening(context, piece, {
    part: 'upperStage',
    finish: FINISHES.parts,
    look: PAINT,
    range: CORE_CUT,
    shape: tanksGeometry,
    always: restGeometry(),
  });
  const hydrogen = buildLiquid(skins, {
    part: 'upperStage',
    tones: HYDROGEN_TONES,
    radius: R - WALL - 0.02,
    span: [TANK.from - 0.6, TANK.to - 0.3],
    dome: 0.85,
    range: CORE_CUT,
  });
  const oxygen = buildLiquid(skins, {
    part: 'upperStage',
    tones: OXYGEN_TONES,
    radius: SMALL.radius - WALL - 0.02,
    span: [SMALL.from - 0.3, SMALL.to - 0.12],
    dome: 0.55,
    range: CORE_CUT,
  });
  opening.addInside(
    skins.mesh('upperStage', insideGeometry(), FINISHES.inside, INSIDE),
    hydrogen.mesh,
    oxygen.mesh,
  );
  piece.anchor('upperStage', 74.4, 0, R);
  let left = 0;
  const show = (open: number) => {
    opening.show(open);
    [hydrogen, oxygen].forEach((tank) => tank.fill(left, open > 0));
  };
  return {
    show,
    setState({ mass }, open) {
      left = mass.parts.upperFuel / FULL_MASS.upperFuel;
      show(open);
    },
  };
}
