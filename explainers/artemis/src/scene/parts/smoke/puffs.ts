import { FULL_TURN, clamp, lerp, smoothstep } from '@core/math';
import { seededRandom } from '@core/random';
import type { AssemblyState, Point } from '../../../ids';
import { FLIGHT, MOMENTS, PIECE_PIVOTS, placeAt } from '../../../model';
import { BOOSTER, METRES_PER_KM, PAD_FOCUS } from '../../../model/scale';
import { cross, scaled, sum } from '../../../model/vectors';
import { MOUND } from '../../constants';
import { axisPoint } from '../../pose';

export interface Spot {
  x: number;
  y: number;
  z: number;
  size: number;
  age: number;
  cover: number;
  dirt: number;
  glow: number;
}

export type Emitter = (state: AssemblyState, clock: number) => readonly Spot[];

type Random = () => number;

const SEED = 414;
const SMALL_SHARE = 0.24;
const SOFTEST = 14;

function many<T>(count: number, make: (share: number, index: number) => T): readonly T[] {
  return Array.from({ length: count }, (_, index) => make(index / count, index));
}

const TRENCH = {
  count: 96,
  from: -5.4,
  span: 13,
  exit: 52,
  deep: 5,
  last: 95,
} as const;

function trenchSteam(random: Random, scale: number): Emitter {
  const puffs = many(Math.round(TRENCH.count * scale), (share, index) => {
    const early = random();
    return {
      born: TRENCH.from + share ** 1.15 * TRENCH.span,
      end: index % 5 < 3 ? 1 : -1,
      aside: (random() + random() - 1) * 0.62,
      reach: 24 + 105 * random() ** 1.3,
      lift: 0.35 + 0.65 * random(),
      size: 8 + 11 * early,
      dark: random(),
    };
  });
  return ({ seconds, pad }) => {
    if (seconds < TRENCH.from || seconds > TRENCH.last) return [];
    return puffs.flatMap(({ born, end, aside, reach, lift, size, dark }) => {
      const age = seconds - born;
      if (age <= 0) return [];
      const thrown = 1 - Math.exp(-age / 2.7);
      const out = reach * thrown + age * 0.9;
      const tall = lift * (9 * thrown + 62 * (1 - Math.exp(-age / 11)) + age * 0.5);
      const grown = size * (0.42 + 1.75 * (1 - Math.exp(-age / 4)) + age * 0.028);
      const z = end * (TRENCH.exit + out * Math.cos(aside));
      const x = Math.sin(aside) * out * 1.25 + age * 0.8;
      const slope = MOUND.height * smoothstep(Math.abs(z), 70, 114);
      return [
        {
          x: pad.groundX + x,
          y: pad.groundY - TRENCH.deep * Math.exp(-age) + tall - slope + grown * 0.35,
          z,
          size: grown,
          age,
          cover: smoothstep(age, 0, 0.3) * (1 - smoothstep(age, 26, 74)),
          dirt: born > 0 ? 0.35 + 0.4 * dark : 0.04,
          glow: 1,
        },
      ];
    });
  };
}

const SKIRT = { count: 52, span: 9, last: 80 } as const;

function skirtDust(random: Random, scale: number): Emitter {
  const puffs = many(Math.round(SKIRT.count * scale), (share, index) => ({
    born: 0.1 + share * SKIRT.span,
    way: (index * 2.399963) % FULL_TURN,
    reach: 14 + 62 * random(),
    size: 8 + 9 * random(),
    lift: random(),
    dark: random(),
  }));
  return ({ seconds, pad }) => {
    if (seconds < 0 || seconds > SKIRT.last) return [];
    return puffs.flatMap(({ born, way, reach, size, lift, dark }) => {
      const age = seconds - born;
      if (age <= 0) return [];
      const out = 17 + reach * (1 - Math.exp(-age / 2.4)) + age * 1.2;
      const grown = size * (0.45 + 1.7 * (1 - Math.exp(-age / 3.4)) + age * 0.03);
      return [
        {
          x: pad.groundX + Math.sin(way) * out + age * 0.8,
          y:
            pad.groundY +
            grown * 0.42 +
            lift * 34 * (1 - Math.exp(-age / 9)) -
            MOUND.height * smoothstep(out, 66, 104),
          z: Math.cos(way) * out,
          size: grown,
          age,
          cover: smoothstep(age, 0, 0.4) * (1 - smoothstep(age, 18, 60)) * 0.94,
          dirt: 0.5 + 0.4 * dark,
          glow: 1,
        },
      ];
    });
  };
}

const COLUMN = {
  count: 60,
  first: 13,
  growth: 1.122,
  pace: 0.85,
  thinFrom: 16,
  thinTo: 46,
  spent: 127,
} as const;

interface Flown {
  readonly x: number;
  readonly y: number;
  readonly far: number;
}

const PATH: readonly Flown[] = many(COLUMN.spent + 30, (_, second) => second).reduce<Flown[]>(
  (path, second) => {
    const { heightKm, downrangeKm } = placeAt(second, FLIGHT);
    const [x, y] = [downrangeKm * METRES_PER_KM, heightKm * METRES_PER_KM];
    const last = path.at(-1);
    path.push({ x, y, far: last ? last.far + Math.hypot(x - last.x, y - last.y) : 0 });
    return path;
  },
  [],
);

function flownAt(far: number): Flown {
  const next = Math.max(
    1,
    PATH.findIndex((point) => point.far >= far),
  );
  const [a, b] = [PATH[next - 1], PATH[next]];
  const share = clamp((far - a.far) / Math.max(b.far - a.far, 1e-3), 0, 1);
  return { x: lerp(a.x, b.x, share), y: lerp(a.y, b.y, share), far };
}

function farAt(seconds: number): number {
  const at = clamp(seconds, 0, PATH.length - 1.001);
  const low = Math.floor(at);
  return lerp(PATH[low].far, PATH[low + 1].far, at - low);
}

function smokeColumn(random: Random, scale: number): Emitter {
  const count = Math.round(COLUMN.count * scale);
  const growth = COLUMN.growth ** (1 / scale);
  const puffs = many(count, () => ({
    way: random() * FULL_TURN,
    aside: random(),
    wide: 0.8 + 0.45 * random(),
  }));
  const burntOut = farAt(COLUMN.spent);
  return ({ seconds, place, pose }) => {
    if (seconds < 1 || seconds >= PATH.length - 1) return [];
    const here = farAt(seconds);
    const now = flownAt(here);
    const [exitX, exitY] = axisPoint(pose, 0);
    const thin = lerp(1, 0.3, smoothstep(place.heightKm, COLUMN.thinFrom, COLUMN.thinTo));
    return puffs.flatMap(({ way, aside, wide }, index) => {
      const step = (index + seconds * COLUMN.pace) % count;
      const behind = COLUMN.first * growth ** step;
      const far = here - behind;
      if (far <= 0 || far > burntOut) return [];
      const { x, y } = flownAt(far);
      const size = wide * (4.6 + 0.16 * behind ** 0.86);
      const off = aside * size * 0.45;
      const edge = smoothstep(step, 0, 5) * (1 - smoothstep(step, count - 6, count));
      return [
        {
          x: exitX + x - now.x + Math.sin(way) * off,
          y: exitY + y - now.y,
          z: Math.cos(way) * off,
          size,
          age: step * 0.4,
          cover: edge * thin * 0.9,
          dirt: 0.2,
          glow: 0.35 * Math.exp(-behind / 90),
        },
      ];
    });
  };
}

interface Vent {
  readonly along: number;
  readonly side: number;
  readonly front: number;
  readonly drift: Point;
  readonly count: number;
  readonly size: number;
}

const VENTS: readonly Vent[] = [
  { along: 62.6, side: 3.6, front: 2.6, drift: [30, 2.5, 13], count: 30, size: 1.5 },
  { along: 75.2, side: 2, front: 1.8, drift: [20, 1, 9], count: 18, size: 0.9 },
  { along: 47.4, side: 3.2, front: 3, drift: [22, -7, 12], count: 18, size: 1.1 },
  { along: 7.4, side: 3.5, front: 3.2, drift: [20, -8, 15], count: 18, size: 1.9 },
  { along: 7.4, side: -3.5, front: 3.2, drift: [-13, -8, 17], count: 16, size: 1.7 },
];
const VENT_LAP = 11;
const FUELLED_FROM = MOMENTS.filling + 4000;

function vapour(random: Random, scale: number): Emitter {
  const puffs = VENTS.flatMap((vent) =>
    many(Math.max(2, Math.round(vent.count * scale)), (share) => ({
      vent,
      share,
      sway: random() * FULL_TURN,
      wide: 0.75 + 0.5 * random(),
    })),
  );
  return ({ seconds, pad, pose }, clock) => {
    if (pad.vapour <= 0 || seconds < FUELLED_FROM || pose.focus !== PAD_FOCUS) return [];
    return puffs.map(({ vent, share, sway, wide }) => {
      const lap = (share + clock / VENT_LAP) % 1;
      const [dx, dy, dz] = scaled(vent.drift, lap ** 0.85);
      const [x, y, z] = axisPoint(pose, vent.along, vent.side, vent.front);
      const swing = lap * 1.7;
      return {
        x: x + dx + Math.sin(sway + lap * 5) * swing * 0.5,
        y: y + dy + Math.cos(sway * 2 + lap * 4) * swing,
        z: z + dz + Math.sin(sway * 3 + lap * 3) * swing * 0.6,
        size: vent.size * wide * (0.7 + 4.4 * lap ** 0.8),
        age: SOFTEST,
        cover: smoothstep(lap, 0, 0.05) * (1 - lap) ** 1.1 * 0.78 * pad.vapour,
        dirt: 0,
        glow: 0,
      };
    });
  };
}

const SPENT = { count: 15, reach: 60, lap: 2.6, units: 6 } as const;

function spentBoosters(random: Random, scale: number): Emitter {
  const puffs = (['boosterEast', 'boosterWest'] as const).flatMap((piece) =>
    many(Math.max(3, Math.round(SPENT.count * scale)), (share) => ({
      piece,
      share,
      sway: random() - 0.5,
      rise: random() - 0.5,
    })),
  );
  return ({ pieces, pose, map, unit }, clock) => {
    if (map !== null) return [];
    return puffs.flatMap(({ piece, share, sway, rise }) => {
      const { state, at, nose, turn, fade } = pieces[piece];
      if (state !== 'away') return [];
      const lap = (share + unit * 0.35 + clock / SPENT.lap) % 1;
      const side = cross(nose, [0, 0, 1]);
      const tail = sum(scaled(nose, Math.cos(turn)), scaled(side, -Math.sin(turn)));
      const [pivot] = PIECE_PIVOTS[piece];
      const root = sum(at, scaled(tail, -(pivot - BOOSTER.span[0])));
      const [x, y, z] = sum(root, scaled(pose.nose, -1 - SPENT.reach * lap ** 1.2));
      const wide = 1.6 + 12 * lap;
      return [
        {
          x: x + sway * wide,
          y: y + rise * wide,
          z: z + (sway + rise) * wide * 0.5,
          size: wide,
          age: SOFTEST,
          cover: smoothstep(lap, 0, 0.05) * (1 - lap) ** 1.6 * 0.34 * fade,
          dirt: 0.5,
          glow: 3.4 * Math.exp(-lap * 9) * fade,
        },
      ];
    });
  };
}

const SPLASH = { count: 46, gravity: 9.8 } as const;

function seaSpray(random: Random, scale: number): Emitter {
  const drops = many(Math.round(SPLASH.count * scale), (share) => ({
    way: share * FULL_TURN * 5 + random(),
    up: 5 + 9 * random(),
    out: 2.5 + 6.5 * random(),
    size: 0.5 + 1.1 * random(),
    late: random() * 0.25,
  }));
  return ({ seconds, run, pad }) => {
    const since = seconds - MOMENTS.splash;
    if (run.kind !== 'flight' || since < 0 || since > 14) return [];
    return drops.flatMap(({ way, up, out, size, late }) => {
      const age = since - late;
      if (age <= 0) return [];
      const y = up * age - (SPLASH.gravity * age * age) / 2;
      const mist = y < -0.6;
      const height = Math.max(y, -0.6 + 0.12 * age);
      const far = 2.1 + out * Math.min(age, 2.2);
      return [
        {
          x: Math.sin(way) * far,
          y: pad.groundY + height + 0.4,
          z: Math.cos(way) * far,
          size: size * (1 + age * 0.9),
          age,
          cover: smoothstep(age, 0, 0.08) * (1 - smoothstep(age, 1.4, mist ? 7 : 12)) * 0.75,
          dirt: 0,
          glow: 0,
        },
      ];
    });
  };
}

export function emittersOf(software: boolean): readonly Emitter[] {
  const random = seededRandom(SEED);
  const scale = software ? SMALL_SHARE : 1;
  return [trenchSteam, skirtDust, smokeColumn, vapour, spentBoosters, seaSpray].map((emitter) =>
    emitter(random, scale),
  );
}
