import type { AssemblyState } from '../../../ids';
import { CORE } from '../../../model/scale';
import { FULL_MASS } from '../../../model/mass';
import { ROCKET } from '../../../theme';
import { CORE_CUT } from '../../constants';
import { FINISHES } from '../../finishes';
import { domeOf, edges, gridded, inset, plain } from '../../geometry/interior';
import { around, box, joined, lathe, pipe, rod, tinted } from '../../geometry/solids';
import type { Profile } from '../../geometry/solids';
import { INSIDE } from '../../shaders/inside';
import type { Skins } from '../skin';
import { HYDROGEN_TONES, OXYGEN_TONES, buildLiquid } from './liquid';

const WALL = 0.25;
const DOME_WALL = 0.2;
const INNER = CORE.radius - WALL;
const [HYDROGEN_LOW, HYDROGEN_HIGH] = CORE.hydrogen;
const [OXYGEN_LOW, OXYGEN_HIGH] = CORE.oxygen;
const LIQUID_GAP = 0.03;
const TONES = {
  hydrogen: '#c3cdd0',
  oxygen: '#b9c4d2',
  between: '#8c9276',
  above: '#b7a98c',
  dome: '#d9d4c6',
  pipe: '#c98a48',
  bottle: '#c9b27a',
  steel: '#8b9096',
} as const;

const DOMES = [
  [HYDROGEN_LOW + CORE.hydrogenDome, HYDROGEN_LOW],
  [HYDROGEN_HIGH - CORE.hydrogenDome, HYDROGEN_HIGH],
  [OXYGEN_LOW + CORE.oxygenDome, OXYGEN_LOW],
  [OXYGEN_HIGH - CORE.oxygenDome, OXYGEN_HIGH],
] as const;

function walls(skin: Profile) {
  const inner = inset(skin, WALL);
  const band = (from: number, to: number, color: string) =>
    gridded(
      [
        [from, INNER],
        [to, INNER],
      ],
      CORE_CUT,
      color,
    );
  const cone = inner.filter(([along]) => along >= CORE.forwardSkirt[1] - 0.4);
  return [
    band(HYDROGEN_LOW, HYDROGEN_HIGH - CORE.hydrogenDome, TONES.hydrogen),
    band(HYDROGEN_HIGH - CORE.hydrogenDome, OXYGEN_LOW + CORE.oxygenDome, TONES.between),
    band(OXYGEN_LOW + CORE.oxygenDome, OXYGEN_HIGH - CORE.oxygenDome, TONES.oxygen),
    band(OXYGEN_HIGH - CORE.oxygenDome, CORE.forwardSkirt[1] - 0.4, TONES.above),
    gridded(cone, CORE_CUT, TONES.above),
    edges(skin, inner, CORE_CUT, ROCKET.cutEdge),
  ];
}

function between() {
  const sump = OXYGEN_LOW - 1.2;
  const feed = [
    tinted(rod([0, OXYGEN_LOW + 0.15, 0], [0, sump - 0.3, 0], 0.32, 16), TONES.pipe),
    ...[1, -1].map((side) =>
      tinted(
        pipe(
          [
            [0, sump, 0],
            [0, sump - 0.05, side * 2],
            [0, sump, side * 3.4],
            [0, sump, side * 4.1],
          ],
          0.22,
          24,
          12,
        ),
        TONES.pipe,
      ),
    ),
  ];
  const beamAt = CORE.ring[0] + 2.1;
  const beam = [0.5, 2].map((turn) =>
    tinted(
      rod(around(INNER, turn, beamAt), around(INNER, turn + Math.PI, beamAt), 0.22, 10),
      TONES.steel,
    ),
  );
  const bottles = [1.3, 2.3, 3.6, 4.4].map((turn) =>
    tinted(
      lathe(
        [
          [-0.5, 0],
          [-0.35, 0.36],
          [0, 0.5],
          [0.35, 0.36],
          [0.5, 0],
        ],
        { segments: 20 },
      ).translate(...around(3.2, turn, CORE.ring[0] + 3.6)),
      TONES.bottle,
    ),
  );
  const boxes = [1.1, 1.9, 2.8, 3.8, 4.6].map((turn) =>
    tinted(
      box([0, 0, 0], [0.8, 0.6, 0.5])
        .rotateY(turn)
        .translate(...around(3.55, turn, CORE.forwardSkirt[0] + 1.6)),
      TONES.steel,
    ),
  );
  return [...feed, ...beam, ...bottles, ...boxes].map(plain);
}

export function buildCoreInside(skins: Skins, skin: Profile) {
  const domes = DOMES.map(([rim, tip]) =>
    domeOf(
      { rim, tip, radius: INNER, thick: DOME_WALL, color: TONES.dome, edge: ROCKET.cutEdge },
      CORE_CUT,
    ),
  );
  const frame = skins.mesh(
    'coreStage',
    joined([...walls(skin), ...domes, ...between()]),
    FINISHES.inside,
    INSIDE,
  );
  const radius = INNER - LIQUID_GAP;
  const hydrogen = buildLiquid(skins, {
    part: 'hydrogenTank',
    tones: HYDROGEN_TONES,
    radius,
    span: [HYDROGEN_LOW + DOME_WALL, HYDROGEN_HIGH - DOME_WALL],
    dome: CORE.hydrogenDome,
    range: CORE_CUT,
  });
  const oxygen = buildLiquid(skins, {
    part: 'oxygenTank',
    tones: OXYGEN_TONES,
    radius,
    span: [OXYGEN_LOW + DOME_WALL, OXYGEN_HIGH - DOME_WALL],
    dome: CORE.oxygenDome,
    range: CORE_CUT,
  });
  return {
    meshes: [frame, hydrogen.mesh, oxygen.mesh],
    fill({ mass }: AssemblyState, shown: boolean) {
      hydrogen.fill(mass.parts.hydrogen / FULL_MASS.hydrogen, shown);
      oxygen.fill(mass.parts.oxygen / FULL_MASS.oxygen, shown);
    },
  };
}
