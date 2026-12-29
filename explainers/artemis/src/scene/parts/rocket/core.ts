import { Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { ENGINE_IDS } from '../../../ids';
import type { AssemblyState, EngineId, PartId, Point } from '../../../ids';
import { CONE, CORE, ENGINE, ENGINE_PLACES, OXYGEN_PIPE } from '../../../model/scale';
import { ROCKET } from '../../../theme';
import { CORE_CUT } from '../../constants';
import { FINISHES } from '../../finishes';
import { band, checker, flag, paintedSheet, patch, streaks } from '../../geometry/paint';
import type { Sheet } from '../../geometry/paint';
import { around, box, joined, lathe, pipe, rod, tinted } from '../../geometry/solids';
import type { Profile } from '../../geometry/solids';
import { nozzleLook } from '../../shaders/nozzle';
import { FOAM, PAINT } from '../../shaders/skin';
import { level } from '../context';
import type { PartContext } from '../context';
import { buildCoreInside } from './coreInside';
import { Opening } from './opening';
import type { Piece } from './pieces';

const { radius: R } = CORE;
const FLANGE = 0.09;
const FOAM_TOP = CONE.span[1];
const SKIN: Profile = [
  [CORE.engineSection[1], R],
  ...[CORE.ring[0], CORE.ring[1], CORE.oxygen[1]].flatMap((at): Profile => [
    [at - 0.42, R],
    [at - 0.28, R + FLANGE],
    [at + 0.28, R + FLANGE],
    [at + 0.42, R],
  ]),
  [CORE.forwardSkirt[1] - 0.3, R],
  [CORE.forwardSkirt[1] - 0.2, R + FLANGE],
  [CORE.forwardSkirt[1] + 0.2, R + FLANGE],
  [CORE.forwardSkirt[1] + 0.34, R - 0.06],
  [FOAM_TOP - 0.5, CONE.topRadius + 0.12],
  [FOAM_TOP - 0.42, CONE.topRadius + 0.19],
  [FOAM_TOP, CONE.topRadius + 0.17],
];

function paintFoam(sheet: Sheet): void {
  const { bottom, top } = sheet;
  band(sheet, bottom, top, ROCKET.foam);
  band(sheet, CORE.hydrogen[0], CORE.hydrogen[0] + 1.6, '#b98a4a');
  band(sheet, CORE.ring[0], CORE.ring[1], '#b86a30');
  band(sheet, CORE.oxygen[0], CORE.oxygen[1], '#bd5f29');
  band(sheet, CORE.oxygen[1], CORE.forwardSkirt[1], '#c37236');
  band(sheet, CONE.span[0], top, '#c88a42');
  streaks(sheet, [CORE.hydrogen[0], CORE.ring[0]], 260, ['#b85c25', '#cf7236', '#a9521f'], 11);
  streaks(sheet, [CORE.oxygen[0], CORE.forwardSkirt[1]], 90, ['#b2592a', '#cc7438'], 12);
  streaks(sheet, [CONE.span[0], top], 60, ['#b87a38', '#d79c50'], 13);
  const barrel = (CORE.ring[0] - CORE.hydrogen[0]) / 5;
  for (let ring = 1; ring < 5; ring += 1) {
    const at = CORE.hydrogen[0] + ring * barrel;
    band(sheet, at - 0.09, at + 0.09, '#d28243');
  }
  [CORE.ring[0], CORE.ring[1], CORE.forwardSkirt[1]].forEach((at) =>
    band(sheet, at - 0.36, at + 0.36, '#e3c08a'),
  );
  band(sheet, CORE.oxygen[1] - 0.2, CORE.oxygen[1] + 0.2, '#d9a565');
  band(sheet, top - 0.6, top, '#efe6d6');
  const { context, round } = sheet;
  context.fillStyle = 'rgba(70,30,8,.2)';
  for (let rib = 0; rib < 96; rib += 1)
    context.fillRect(
      (rib / 96 - 0.5) * round,
      CORE.ring[0] + 0.5,
      0.09,
      CORE.ring[1] - CORE.ring[0] - 1,
    );
  [-5.2, 5.4].forEach((x) => {
    checker(sheet, [x, 33], 1);
    checker(sheet, [x, 57.4], 1);
    checker(sheet, [x, 18], 1);
  });
  [-3.1, 3.6].forEach((x) => patch(sheet, [x, 48.6], [0.5, 0.5], '#efe9dd'));
}

function paintAft(sheet: Sheet): void {
  const { bottom, top, context, round } = sheet;
  band(sheet, bottom, top, '#e6e3da');
  streaks(sheet, [bottom, top], 90, ['#d9d4c8', '#cbc5b6', '#efece4'], 14);
  context.fillStyle = 'rgba(60,60,66,.35)';
  for (let panel = 0; panel < 16; panel += 1)
    context.fillRect((panel / 16 - 0.5) * round, bottom, 0.05, top - bottom);
  [6.9, 9.2].forEach((at) => band(sheet, at, at + 0.06, 'rgba(60,60,66,.4)'));
  flag(sheet, [4.6, 8.1], 2.3);
  [-4.9, 8.9, -9].forEach((x) => checker(sheet, [x, 10.4], 0.9));
}

function aftGeometry(): BufferGeometry {
  return lathe(
    [
      [3.5, 3.55],
      [4.2, 3.95],
      [CORE.engineSection[0], R],
      [CORE.engineSection[1], R],
    ],
    { map: CORE.engineSection },
  );
}

const PIPE_TOP = OXYGEN_PIPE.span[1];

function bracketsOn(side: number): readonly BufferGeometry[] {
  return Array.from({ length: 13 }, (_, index) => OXYGEN_PIPE.span[0] + 2 + index * 3.2).map((at) =>
    tinted(box([0, at, side * (R + 0.24)], [0.62, 0.16, 0.5]), '#f0e6d2'),
  );
}

function pipesGeometry(): BufferGeometry {
  const { span, offset, radius } = OXYGEN_PIPE;
  const parts = [1, -1].flatMap((side) => {
    const route: Point[] = [
      [0, PIPE_TOP - 0.3, side * (R - 0.4)],
      [0, PIPE_TOP - 0.36, side * (offset - 0.12)],
      [0, PIPE_TOP - 0.9, side * offset],
      [0, (span[0] + PIPE_TOP) / 2, side * offset],
      [0, span[0] + 1, side * offset],
      [0, span[0] - 0.2, side * (offset - 0.05)],
      [0, span[0] - 1.4, side * (R - 0.5)],
    ];
    return [tinted(pipe(route, radius, 40, 12), '#c77f3c'), ...bracketsOn(side)];
  });
  return joined(parts);
}

function tunnelGeometry(): BufferGeometry {
  const turn = CORE_CUT.tunnel;
  const cover = lathe(
    [
      [12, R + 0.02],
      [12.5, R + 0.24],
      [61, R + 0.24],
      [61.5, R + 0.02],
    ],
    { from: turn - 0.085, to: turn + 0.085, segments: 90 },
  );
  const sides = [-1, 1].map((side) => {
    const [x, , z] = around(R + 0.12, turn + side * 0.085, 0);
    return box([0, 36.7, 0], [0.05, 48.6, 0.25])
      .rotateY(turn + side * 0.085)
      .translate(x, 0, z);
  });
  return joined([cover, ...sides].map((part) => tinted(part, '#cf8a45')));
}

const BELL: Profile = [
  [0, ENGINE.radius],
  [0.12, ENGINE.radius],
  [0.6, 1.1],
  [1.3, 0.94],
  [2, 0.72],
  [2.5, 0.5],
  [2.85, 0.28],
  [3, 0.2],
  [3.2, 0.27],
  [3.45, 0.32],
];

function bellGeometry(): BufferGeometry {
  const hoops = [0.12, 0.45, 0.8, 1.15, 1.5, 1.85, 2.2].map((at) => {
    const wide = BELL.findIndex(([along]) => along > at);
    const [[a, ra], [b, rb]] = [BELL[wide - 1], BELL[wide]];
    const r = ra + ((rb - ra) * (at - a)) / (b - a);
    return tinted(
      lathe(
        [
          [at - 0.035, r],
          [at - 0.025, r + 0.045],
          [at + 0.025, r + 0.045],
          [at + 0.035, r],
        ],
        { segments: 36 },
      ),
      '#8b8683',
    );
  });
  const outside = tinted(lathe(BELL, { segments: 36 }), '#6f6a68');
  const lining = tinted(
    lathe(
      BELL.slice(0, 8).map(([along, r]) => [along, Math.max(0.05, r - 0.04)] as const),
      { segments: 36, inside: true },
    ),
    '#3a3432',
  );
  const head = [
    tinted(
      lathe(
        [
          [3.3, 0.55],
          [3.5, 0.7],
          [4, 0.72],
          [4.4, 0.5],
        ],
        { segments: 20 },
      ),
      '#a6a29d',
    ),
    tinted(rod([-0.75, 2.6, 0.25], [-0.62, 4.4, 0.2], 0.26, 12), '#b0aca6'),
    tinted(rod([0.75, 2.5, -0.2], [0.6, 4.4, -0.2], 0.3, 12), '#9d9994'),
    tinted(rod([0.2, 2.9, 0.75], [0.15, 4.4, 0.6], 0.2, 10), '#b8a184'),
    tinted(
      pipe(
        [
          [0.75, 2.7, -0.2],
          [0.9, 2.1, 0.3],
          [0.4, 2, 0.75],
          [-0.3, 2.3, 0.75],
          [-0.75, 2.8, 0.25],
        ],
        0.09,
        24,
        8,
      ),
      '#c4c0ba',
    ),
  ];
  return joined([outside, lining, ...hoops, ...head]);
}

const NAMED: Readonly<Record<EngineId, PartId>> = {
  e2047: 'engine2047',
  e2059: 'engine2059',
  e2062: 'engine2062',
  e2061: 'engine2061',
};

const ENGINE_REACH = 1.45;

function enginesGeometry(): BufferGeometry {
  return joined(
    ENGINE_IDS.map((id) => {
      const [x, z] = ENGINE_PLACES[id];
      return bellGeometry().translate(x, 0, z);
    }),
  );
}

export interface CoreBody {
  show(open: number): void;
  setState(state: AssemblyState, open: number): void;
}

export function buildCore(context: PartContext, piece: Piece): CoreBody {
  const { group, skins, pivot } = piece;
  const place = (geometry: BufferGeometry) => geometry.translate(0, -pivot, 0);
  const foamMap = context.tracker.track(
    paintedSheet({ bottom: 11.8, top: FOAM_TOP, radius: R, width: 1024, height: 2048 }, paintFoam),
  );
  const aftMap = context.tracker.track(
    paintedSheet({ bottom: 4.9, top: 11.8, radius: R, width: 1024, height: 256 }, paintAft),
  );
  const opening = new Opening(context, piece, {
    part: 'coreStage',
    finish: { ...FINISHES.foam, map: foamMap },
    look: FOAM,
    range: CORE_CUT,
    shape: (from, to) => lathe(SKIN, { from, to, segments: 96 }),
  });
  const aft = skins.mesh(
    'coreStage',
    place(aftGeometry()),
    { ...FINISHES.paint, map: aftMap },
    PAINT,
  );
  const floor = tinted(
    lathe(
      [
        [3.6, 0],
        [3.55, 3.5],
      ],
      { segments: 40 },
    ),
    '#5b5753',
  );
  const fittings = skins.mesh(
    'oxygenPipe',
    place(joined([pipesGeometry(), tunnelGeometry(), floor])),
    FINISHES.parts,
    PAINT,
  );
  const uChosen = { value: new Vector3() };
  const uFire = level(0);
  const engines = skins.mesh(
    'engines',
    place(enginesGeometry()),
    FINISHES.nozzle,
    nozzleLook({ uChosen, uFire }, { key: 'engines', bottom: -pivot, reach: ENGINE_REACH }),
  );
  group.add(aft, fittings, engines);
  ENGINE_IDS.forEach((id) => {
    const [x, z] = ENGINE_PLACES[id];
    piece.anchor(NAMED[id], 0.1, x + Math.sign(x) * 0.8, z + Math.sign(z) * 0.8);
  });
  const inside = buildCoreInside(skins, SKIN);
  opening.addInside(...inside.meshes);
  piece.anchor('coreStage', 40, -R * 0.4, R * 0.92);
  piece.anchor('hydrogenTank', 28, 0, 1.5);
  piece.anchor('oxygenTank', 56.6, 0, 1.5);
  piece.anchor('oxygenPipe', 30, 0, OXYGEN_PIPE.offset + OXYGEN_PIPE.radius);
  piece.anchor('engines', 1.6, 0, ENGINE.spacing + 1);
  let latest: AssemblyState | undefined;
  const show = (open: number) => {
    opening.show(open);
    if (latest) inside.fill(latest, open > 0);
  };
  return {
    show,
    setState(state, open) {
      latest = state;
      const { engine, fire } = state;
      const [x, z] = engine ? ENGINE_PLACES[engine] : [0, 0];
      uChosen.value.set(x, engine ? 1 : 0, z);
      uFire.value = Math.max(...fire.engines);
      show(open);
    },
  };
}
