import { Color, Vector4 } from 'three';
import type { BufferGeometry, Scene } from 'three';
import { FULL_TURN } from '@core/math';
import { seededRandom } from '@core/random';
import type { WindReading } from '../../../ids';
import { FIELD } from '../../../theme';
import { LAYERS } from '../constants';
import { GLOWING, drawn, geometryOf, instancedOf, level, quad, shaded } from '../context';
import type { FieldContext } from '../context';
import { BAND, SHELL_FRAGMENT, SHELL_VERTEX } from '../shaders/shells';
import { WIND_FRAGMENT, WIND_RANGE_RE, WIND_VERTEX } from '../shaders/wind';

const STREAKS = {
  full: 4000,
  small: 2400,
  near: 40,
  seed: 386,
  widest: 31,
  inward: 0.62,
  flat: 0.28,
} as const;
const STREAK_RE = { least: 0.7, most: 2.1 } as const;
const SHELL = { along: 72, inward: 8, last: 2.62 } as const;

function lookedAcross(turn: number): number {
  return turn - STREAKS.flat * Math.sin(2 * turn);
}

export function buildWind(context: FieldContext, scene: Scene): (travelRe: number) => void {
  const random = seededRandom(STREAKS.seed);
  const count = context.small ? STREAKS.small : STREAKS.full;
  const [seeds, looks]: [number[], number[]] = [[], []];
  for (let streak = 0; streak < count; streak += 1) {
    seeds.push(
      random() * WIND_RANGE_RE.long,
      0.3 + STREAKS.widest * random() ** STREAKS.inward,
      lookedAcross(random() * FULL_TURN),
      random(),
    );
    looks.push(
      STREAK_RE.least + (STREAK_RE.most - STREAK_RE.least) * random(),
      random(),
      streak < STREAKS.near ? 1 : 0,
    );
  }
  const uTravel = level();
  const material = shaded(
    context,
    { uTravel, uFlow: { value: context.flow.texture } },
    { vertexShader: WIND_VERTEX, fragmentShader: WIND_FRAGMENT, ...GLOWING },
  );
  const geometry = instancedOf(quad(), { aSeed: [4, seeds], aLook: [3, looks] });
  scene.add(drawn(context, geometry, material, 'wind', LAYERS.wind));
  return (travelRe) => {
    uTravel.value = travelRe;
  };
}

function shellGeometry(): BufferGeometry {
  const { along, inward, last } = SHELL;
  const places: number[] = [];
  const index: number[] = [];
  ([1, -1] as const).forEach((side, half) => {
    const first = half * (along + 1) * (inward + 1);
    for (let step = 0; step <= along; step += 1) {
      for (let row = 0; row <= inward; row += 1) {
        places.push(0.004 + (step / along) ** 1.3 * last, (row / inward) ** 1.5 * BAND, side);
        if (step === along || row === inward) continue;
        const here = first + step * (inward + 1) + row;
        const next = here + inward + 1;
        index.push(here, here + 1, next, here + 1, next + 1, next);
      }
    }
  });
  return geometryOf({ position: [3, places] }, index);
}

const SHELLS = {
  shock: { color: '#c4deff', look: [1.25, 1.1, 1.75, 9] },
  shield: { color: FIELD.edge, look: [0.72, 1.1, 2.2, 7] },
} as const;

export function buildShells(context: FieldContext, scene: Scene): (wind: WindReading) => void {
  const geometry = shellGeometry();
  const shells = Object.entries(SHELLS).map(([name, { color, look }]) => {
    const uReach = level(1);
    const material = shaded(
      context,
      { uReach, uTone: { value: new Color(color) }, uLook: { value: new Vector4(...look) } },
      {
        vertexShader: SHELL_VERTEX,
        fragmentShader: SHELL_FRAGMENT,
        ...GLOWING,
      },
    );
    scene.add(drawn(context, geometry, material, name, LAYERS.shells));
    return uReach;
  });
  return ({ noseRe, shockRe }) => {
    [shells[0].value, shells[1].value] = [shockRe, noseRe];
  };
}
