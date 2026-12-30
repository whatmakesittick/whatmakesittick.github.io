import type { AssemblyState } from '../../../ids';
import { BOOSTER } from '../../../model/scale';
import { ROCKET } from '../../../theme';
import { BOOSTER_CUT } from '../../constants';
import { FINISHES } from '../../finishes';
import { domeOf, edges, grainGeometry, gridded, inset, plain } from '../../geometry/interior';
import { around, box, joined, lathe, rod, tinted } from '../../geometry/solids';
import type { Profile } from '../../geometry/solids';
import { INSIDE, grainLook } from '../../shaders/inside';
import { level } from '../context';
import type { PartContext } from '../context';
import type { Skins } from '../skin';

const { radius: R, segments, star, starPoints, hollowRadius } = BOOSTER;
const WALL = 0.13;
const CASING = R - WALL;
const [FIRST] = segments;
const LAST = segments[segments.length - 1];
const LEAST_THICK = 0.01;
const BURNED_SHARE = (CASING - hollowRadius) / (BOOSTER.propellantRadius - hollowRadius);
const STAR = { reach: 0.78, seconds: 30 } as const;
const TONES = {
  wall: '#6f6a63',
  deck: '#8f8b83',
  liner: '#3b3531',
  igniter: '#d9b25a',
  joint: '#26262a',
} as const;

function frameGeometry(hull: Profile) {
  const inner = inset(hull, WALL);
  const wall = inner.filter(([along, radius]) => along > 1.2 && radius > WALL);
  const joints = segments.flatMap((at) =>
    [BOOSTER_CUT.from, BOOSTER_CUT.to].map((turn, side) =>
      tinted(
        box([0, 0, 0], [0.05, 0.3, 0.3])
          .rotateY(turn + (side === 0 ? 1 : -1) * 0.02)
          .translate(...around(R - 0.06, turn + (side === 0 ? 0.012 : -0.012), at)),
        TONES.joint,
      ),
    ),
  );
  const top = LAST + 1.5;
  const igniter = [
    tinted(rod([0, LAST - 0.9, 0], [0, LAST + 1.3, 0], 0.2, 16), TONES.igniter),
    tinted(rod([0, LAST + 1.2, 0], [0, LAST + 1.9, 0], 0.34, 16), TONES.deck),
    tinted(rod([0, LAST - 1.25, 0], [0, LAST - 0.9, 0], 0.1, 12, 0.2), TONES.igniter),
  ];
  const deck = tinted(
    lathe([
      [47.55, CASING],
      [47.6, 0],
    ]),
    TONES.deck,
  );
  const throat = tinted(
    lathe(
      [
        [2.1, 0.74],
        [2.7, 0.8],
        [FIRST - 0.1, CASING - 0.1],
      ],
      { from: BOOSTER_CUT.to, to: BOOSTER_CUT.from + 2 * Math.PI, inside: true },
    ),
    TONES.liner,
  );
  return joined([
    gridded(wall, BOOSTER_CUT, TONES.wall),
    edges(hull, inner, BOOSTER_CUT, ROCKET.cutEdge),
    domeOf(
      {
        rim: LAST + 0.15,
        tip: top,
        radius: CASING,
        thick: 0.16,
        color: TONES.deck,
        edge: ROCKET.cutEdge,
      },
      BOOSTER_CUT,
    ),
    ...[...joints, ...igniter, deck, throat].map(plain),
  ]);
}

function shownHollow({ fire }: AssemblyState): number {
  return hollowRadius + (fire.hollowRadius - hollowRadius) * BURNED_SHARE;
}

export interface BoosterFill {
  setState(state: AssemblyState): void;
}

export function boosterInsides(context: PartContext, hull: Profile) {
  const uHollow = level(hollowRadius);
  const uStar = level(1);
  const uBurn = level(0);
  const { uTime } = context.air.uniforms;
  const frame = frameGeometry(hull);
  const [starFrom] = star;
  const grain = grainGeometry(
    {
      casing: CASING,
      hollow: hollowRadius,
      spans: [
        [FIRST, starFrom],
        [starFrom, LAST],
      ],
    },
    BOOSTER_CUT,
  );
  const look = grainLook(
    { casing: CASING, points: starPoints, reach: STAR.reach, star, joints: segments },
    { uHollow, uStar, uBurn, uTime },
  );
  return {
    meshes(skins: Skins) {
      const finish = { color: ROCKET.propellant, roughness: 0.86, metalness: 0 };
      return [
        skins.mesh('boosters', frame, FINISHES.inside, INSIDE),
        skins.mesh('propellant', grain, finish, look),
      ] as const;
    },
    setState(state: AssemblyState) {
      const { fire, seconds } = state;
      uHollow.value = shownHollow(state);
      uStar.value = 1 - Math.min(1, Math.max(0, seconds / STAR.seconds));
      uBurn.value = Math.min(1, fire.boosters * 2.5);
    },
    left: (state: AssemblyState) => shownHollow(state) < CASING - LEAST_THICK,
  };
}
