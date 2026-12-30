import { Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import type { AssemblyState } from '../../../ids';
import { BOOSTER, CORE } from '../../../model/scale';
import { ROCKET } from '../../../theme';
import { BOOSTER_CUT } from '../../constants';
import { FINISHES } from '../../finishes';
import { band, checker, flag, paintedSheet, patch, streaks, wormUp } from '../../geometry/paint';
import type { Sheet } from '../../geometry/paint';
import { around, box, joined, lathe, rod, tinted } from '../../geometry/solids';
import type { Profile } from '../../geometry/solids';
import { nozzleLook } from '../../shaders/nozzle';
import { PAINT } from '../../shaders/skin';
import { level } from '../context';
import type { PartContext } from '../context';
import { boosterInsides } from './boosterInside';
import { Opening } from './opening';
import type { Piece, Pieces } from './pieces';

const { radius: R, segments, offset } = BOOSTER;
const [BOTTOM, TOP] = BOOSTER.span;
const [FIRST] = segments;
const LAST = segments[segments.length - 1];
const SKIRT_TOP = LAST + 3.4;
const LIP = 0.035;

const HULL: Profile = [
  [1, 2.52],
  [1.35, 2.52],
  [3.3, 1.98],
  [3.75, R],
  ...segments.flatMap((at): Profile => [
    [at - 0.2, R],
    [at - 0.16, R + LIP],
    [at + 0.16, R + LIP],
    [at + 0.2, R],
  ]),
  [SKIRT_TOP, R],
  [SKIRT_TOP + 0.05, R + 0.03],
  [SKIRT_TOP + 0.35, R + 0.03],
  [SKIRT_TOP + 0.4, R],
  [50.4, 1.17],
  [51.6, 0.83],
  [52.5, 0.52],
  [53.1, 0.26],
  [TOP - 0.05, 0.1],
  [TOP, 0],
];

function paintHull(sheet: Sheet): void {
  const { bottom, top, round } = sheet;
  band(sheet, bottom, top, ROCKET.white);
  streaks(sheet, [1, SKIRT_TOP], 220, ['#e4e1d8', '#dad6ca', '#f6f4ef', '#d3cdbf'], 21);
  band(sheet, bottom, 3.4, '#dedbd3');
  segments.forEach((at) => {
    band(sheet, at - 0.11, at + 0.11, '#2a2a2d');
    band(sheet, at + 0.11, at + 0.6, '#e6e2d6');
  });
  segments.slice(0, -1).forEach((at) => band(sheet, at + 3.96, at + 4.04, '#8d8a83'));
  band(sheet, SKIRT_TOP - 0.06, SKIRT_TOP + 0.4, '#232326');
  band(sheet, 46, 46.08, '#8d8a83');
  const facing = 0;
  wormUp(sheet, [facing - 0.55, 20.4], 8.2);
  [-round / 2 + 0.6, 1.6].forEach((x) => {
    for (let dash = 0; dash < 15; dash += 1)
      patch(sheet, [x + (dash % 2) * 0.16, 7 + dash * 2.5], [0.16, 1.25], ROCKET.check);
  });
  [5.6, 13.2, 34, 45.2].forEach((at) => {
    checker(sheet, [facing - 0.6, at], 0.8);
    checker(sheet, [facing + round / 2 - 1.4, at], 0.8);
  });
  flag(sheet, [facing - 0.5, 41.2], 1.7);
}

function detailGeometry(towardsCore: 1 | -1): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const add = (geometry: BufferGeometry, color: string) => parts.push(tinted(geometry, color));
  const inner = towardsCore > 0 ? Math.PI / 2 : -Math.PI / 2;
  const tunnel = -inner * 1.18;
  const [x, , z] = around(R + 0.05, tunnel, 0);
  add(box([0, 26, 0], [0.42, 40, 0.16]).rotateY(tunnel).translate(x, 0, z), '#e9e6de');
  [6.6, 7.4].forEach((at) =>
    [-0.5, 0.5].forEach((aside) => {
      const [fromX, , fromZ] = around(R, inner + aside, 0);
      add(
        rod(
          [fromX, at, fromZ],
          [towardsCore * (offset - CORE.radius * 0.94), at + 0.7, fromZ * 1.5],
          0.13,
          8,
        ),
        '#d8d4ca',
      );
    }),
  );
  add(
    lathe(
      [
        [6.5, R + 0.01],
        [6.55, R + 0.14],
        [7.5, R + 0.14],
        [7.55, R + 0.01],
      ],
      { segments: 48 },
    ),
    '#d6d2c8',
  );
  add(box([towardsCore * (R + 0.2), 47.6, 0], [0.75, 1.5, 0.9]), '#dcd8ce');
  [-1, 1].forEach((side) =>
    add(box([towardsCore * (R * 0.74), 46.6, side * (R * 0.86)], [0.06, 2.3, 0.62]), '#efece4'),
  );
  for (let post = 0; post < 4; post += 1) {
    const turn = Math.PI / 4 + (post * Math.PI) / 2;
    add(rod(around(2.4, turn, 0.55), around(2.36, turn, 1.6), 0.3, 10), '#c9c5bb');
  }
  for (let motor = 0; motor < 4; motor += 1) {
    const turn = inner + Math.PI + (motor - 1.5) * 0.24;
    add(rod(around(2.25, turn, 1.5), around(2.13, turn, 2.9), 0.15, 10), '#bdb8ad');
    add(rod(around(1.52, turn, 48.9), around(1.3, turn, 50), 0.13, 10), '#3a3a3d');
  }
  return joined(parts);
}

const BELL: Profile = [
  [BOTTOM, 1.62],
  [BOTTOM + 0.12, 1.62],
  [0.5, 1.34],
  [1.3, 1.02],
  [2.1, 0.74],
];

function bellGeometry(): BufferGeometry {
  return joined([
    tinted(lathe(BELL, { segments: 40 }), '#4b4644'),
    tinted(
      lathe(
        BELL.map(([along, r]) => [along, r - 0.07] as const),
        { segments: 40, inside: true },
      ),
      '#241f1d',
    ),
    tinted(
      lathe(
        [
          [1.15, 2.4],
          [1.7, 0.9],
        ],
        { segments: 40, inside: true },
      ),
      '#67625c',
    ),
  ]);
}

const NEVER_CHOSEN = 0;

export interface Boosters {
  show(open: number): void;
  setState(state: AssemblyState, open: number): void;
}

export function buildBoosters(context: PartContext, pieces: Pieces): Boosters {
  const map = context.tracker.track(
    paintedSheet({ bottom: 1, top: TOP, radius: R, width: 1024, height: 2048 }, paintHull),
  );
  const finish = { ...FINISHES.paint, map };
  const insides = boosterInsides(context, HULL);
  const uFire = level(0);
  const uChosen = { value: new Vector3() };
  const build = (piece: Piece, towardsCore: 1 | -1) => {
    const { group, skins, pivot } = piece;
    const opening = new Opening(context, piece, {
      part: 'boosters',
      finish,
      look: PAINT,
      range: BOOSTER_CUT,
      shape: (from, to) => lathe(HULL, { from, to, segments: 64, map: [1, TOP] }),
    });
    const details = skins.mesh(
      'nozzle',
      joined([detailGeometry(towardsCore), bellGeometry()]).translate(0, -pivot, 0),
      FINISHES.parts,
      nozzleLook({ uFire, uChosen }, { key: 'booster', bottom: -pivot, reach: NEVER_CHOSEN }),
    );
    group.add(details);
    const [frame, grain] = insides.meshes(skins);
    opening.addInside(frame, grain);
    return { opening, grain };
  };
  const both = [build(pieces.boosterWest, 1), build(pieces.boosterEast, -1)];
  const { boosterEast, boosterWest } = pieces;
  boosterEast.anchor('boosters', 33, R * 0.7, R * 0.7);
  boosterWest.anchor('propellant', 14, -1.1, 0.6);
  boosterWest.anchor('hollow', 27, 0, 0.1);
  boosterWest.anchor('star', 40, 0, 0.1);
  boosterWest.anchor('igniter', LAST + 0.6, 0, 0.3);
  boosterWest.anchor('nozzle', FIRST - 4, -1.2, 1);
  let latest: AssemblyState | undefined;
  const show = (open: number) => {
    const left = latest !== undefined && insides.left(latest);
    both.forEach(({ opening, grain }) => {
      opening.show(open);
      grain.visible = open > 0 && left;
    });
  };
  return {
    show,
    setState(state, open) {
      latest = state;
      insides.setState(state);
      uFire.value = Math.min(1, state.fire.boosters * 2);
      show(open);
    },
  };
}
