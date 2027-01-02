import { clamp, smoothstep } from '@core/math';
import { HEAD } from '../parts/skyState';
import type { StormState } from '../parts/skyState';
import { TOWER } from '../parts/stormShape';
import { MIX, onArc } from './airFamily';
import type { Family, Spot } from './airFamily';
import { coolSideM } from './front';

const { hypot, max, min } = Math;

const SECONDS_PER_POINT = { warm: 4.5, cool: 4.5 } as const;
const COLUMN = { coreM: 110, edgeM: 300, riseMs: 30 } as const;
const WARM = { inMs: 15, spinMs: 17, fromDeg: 98, toDeg: 172 } as const;
const COOL = { inMs: 12, spinMs: 15, fallMs: 12, sheetM: 150 } as const;
export const SHOWER = { at: [-300, -4000], halfM: [3000, 1300] } as const;
const PROBE_M = 20;
const HOLDS_M = 420;
const LEANS = { from: 1400, to: 3000, ms: 9 } as const;
const ROOM = { perM: 0.12, leastM: 120, mostM: 380, fallingM: 420 } as const;

function aroundHead([x, , z]: Spot, inMs: number, spinMs: number): readonly [number, number] {
  const [east, south] = [x - HEAD[0], z - HEAD[1]];
  const r = hypot(east, south) + 1;
  return [(-east * inMs + south * spinMs) / r, (-south * inMs - east * spinMs) / r];
}

function awayOf([x, , z]: Spot): number {
  return hypot(x - HEAD[0], z - HEAD[1]);
}

function alongFront(
  [x, , z]: Spot,
  [east, south]: readonly [number, number],
  side: 1 | -1,
): readonly [number, number] {
  const room = coolSideM(x, z) * side;
  const away = [
    ((coolSideM(x + PROBE_M, z) - coolSideM(x - PROBE_M, z)) / (2 * PROBE_M)) * side,
    ((coolSideM(x, z + PROBE_M) - coolSideM(x, z - PROBE_M)) / (2 * PROBE_M)) * side,
  ];
  const into = min(0, east * away[0] + south * away[1]);
  const held = into * (1 - smoothstep(room, 0, HOLDS_M));
  return [east - away[0] * held, south - away[1] * held];
}

function liftAt(spot: Spot): number {
  return 1 - smoothstep(awayOf(spot), COLUMN.coreM, COLUMN.edgeM);
}

function warmWind(_storm: StormState, spot: Spot): Spot {
  const r = awayOf(spot);
  const inward = WARM.inMs * smoothstep(r, COLUMN.coreM * 0.5, COLUMN.edgeM);
  const spin = WARM.spinMs * (1 - smoothstep(r, 250, 1900)) + 2;
  const wind = aroundHead(spot, inward, spin);
  const outside = smoothstep(r, COLUMN.edgeM * 2, COLUMN.edgeM * 4);
  const [alongEast, alongSouth] = alongFront(spot, wind, -1);
  const leans = smoothstep(spot[1], LEANS.from, LEANS.to) * LEANS.ms;
  const far = hypot(...TOWER.from);
  return [
    wind[0] + (alongEast - wind[0]) * outside + (TOWER.from[0] / far) * leans,
    liftAt(spot) * COLUMN.riseMs * (0.35 + 0.65 * smoothstep(spot[1], 60, 700)),
    wind[1] + (alongSouth - wind[1]) * outside + (TOWER.from[1] / far) * leans,
  ];
}

function coolWind(_storm: StormState, spot: Spot): Spot {
  const [x, y, z] = spot;
  const r = awayOf(spot);
  const low = 1 - smoothstep(y, COOL.sheetM, 900);
  const fromShower = [x - SHOWER.at[0], z - SHOWER.at[1]];
  const spread = (7 * low) / (hypot(fromShower[0], fromShower[1]) + 1);
  const wind = aroundHead(
    spot,
    COOL.inMs * low * smoothstep(r, COLUMN.coreM * 0.5, COLUMN.edgeM),
    COOL.spinMs * low * (1 - smoothstep(r, 1100, 3400)),
  );
  const spreads = smoothstep(r, 500, 1500);
  const held = alongFront(
    spot,
    [wind[0] + fromShower[0] * spread * spreads, wind[1] + fromShower[1] * spread * spreads],
    1,
  );
  const falls = y > COOL.sheetM ? -(3 + COOL.fallMs * smoothstep(y, COOL.sheetM, 800)) : 0;
  return [held[0], falls * (1 - liftAt(spot)) + liftAt(spot) * COLUMN.riseMs * 0.5, held[1]];
}

function roomM(spot: Spot): number {
  return clamp(awayOf(spot) * ROOM.perM, ROOM.leastM, ROOM.mostM);
}

const warm = {
  kind: 'warm',
  secondsPerPoint: SECONDS_PER_POINT.warm,
  wind: warmWind,
  roomM,
} as const;
const cool = { kind: 'cool', secondsPerPoint: SECONDS_PER_POINT.cool, wind: coolWind } as const;

export const RING_FAMILIES: readonly Family[] = [
  {
    ...warm,
    id: 'inflow',
    count: MIX.inflow,
    start: (random, share) =>
      onArc(WARM.fromDeg, WARM.toDeg, 2200 + 2300 * random(), 60 + 260 * random(), share),
  },
  {
    ...warm,
    id: 'tornado',
    count: MIX.tornado,
    start: (random, share) =>
      onArc(WARM.fromDeg, WARM.toDeg, 1100 + 900 * random(), 50 + 90 * random(), share),
  },
  {
    ...cool,
    id: 'rear',
    count: MIX.rear,
    roomM,
    start: (random) => [
      SHOWER.at[0] - 900 + (random() - 0.5) * SHOWER.halfM[0] * 2.2,
      120 + 300 * random(),
      SHOWER.at[1] + SHOWER.halfM[1] * (0.2 + 1.4 * random()),
    ],
  },
  {
    ...cool,
    id: 'rain',
    count: MIX.rain,
    roomM: (spot) => max(roomM(spot), ROOM.fallingM * smoothstep(spot[1], 200, 900)),
    start: (random) => [
      SHOWER.at[0] + (random() - 0.5) * SHOWER.halfM[0] * 2,
      1300 + 1300 * random(),
      SHOWER.at[1] + (random() - 0.5) * SHOWER.halfM[1] * 2,
    ],
  },
];
