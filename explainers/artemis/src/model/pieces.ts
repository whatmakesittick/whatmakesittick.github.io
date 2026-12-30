import { clamp, smoothstep, toRadians } from '@core/math';
import { PIECE_IDS } from '../ids';
import type {
  ChuteReading,
  FireReading,
  MomentId,
  PadReading,
  PieceId,
  PieceReading,
  Point,
  PoseReading,
  Run,
} from '../ids';
import { momentUnit, secondsAt } from './clock';
import {
  FULL_FLOW,
  airShare,
  boosterLeft,
  boosterThrottle,
  coreFlow,
  hollowRadius,
} from './engines';
import { ENTRY, entryAt } from './entry';
import { MOMENTS } from './moments';
import { CABIN_FOCUS, ORION_FOCUS, placeAt, poseAt } from './place';
import { GROUND_Y, METRES_PER_KM, PAD_FOCUS, PIECE_PIVOTS, SEA_Y } from './scale';
import { cross, normalised, scaled, sum } from './vectors';

type Drift = readonly [steady: number, growing: number];

interface Departure {
  readonly moment: MomentId;
  readonly along: Drift;
  readonly side: Drift;
  readonly spread: Drift;
  readonly turnDeg: number;
  readonly gone: number;
  readonly anchor: number;
}

const STILL: Drift = [0, 0];

const DEPARTURES: Readonly<Record<PieceId, Departure>> = {
  boosterEast: {
    moment: 'boosters',
    along: [0.8, 1.6],
    side: [1.2, 0.9],
    spread: STILL,
    turnDeg: -6,
    gone: 9,
    anchor: PAD_FOCUS,
  },
  boosterWest: {
    moment: 'boosters',
    along: [0.8, 1.6],
    side: [-1.2, -0.9],
    spread: STILL,
    turnDeg: 6,
    gone: 9,
    anchor: PAD_FOCUS,
  },
  tower: {
    moment: 'tower',
    along: [-6, -10],
    side: [0, -3],
    spread: STILL,
    turnDeg: 4,
    gone: 3,
    anchor: PAD_FOCUS,
  },
  panels: {
    moment: 'tower',
    along: [0, 6],
    side: STILL,
    spread: [3, 2],
    turnDeg: 40,
    gone: 3,
    anchor: PAD_FOCUS,
  },
  core: {
    moment: 'core',
    along: [1.5, 1.2],
    side: STILL,
    spread: STILL,
    turnDeg: 2,
    gone: 6,
    anchor: ORION_FOCUS,
  },
  upper: {
    moment: 'upper',
    along: [3, 3],
    side: [0, 0.4],
    spread: STILL,
    turnDeg: 1,
    gone: 4,
    anchor: ORION_FOCUS,
  },
  module: {
    moment: 'module',
    along: [1.5, 1],
    side: [0, 0.6],
    spread: STILL,
    turnDeg: 5,
    gone: 3.5,
    anchor: CABIN_FOCUS,
  },
  cover: {
    moment: 'cover',
    along: [-8, -6],
    side: [2, 0],
    spread: STILL,
    turnDeg: 90,
    gone: 1.5,
    anchor: CABIN_FOCUS,
  },
};

const FADE_FROM = 0.75;
const TOWARDS_VIEWER: Point = [0, 0, 1];

function driftOf([steady, growing]: Drift, units: number): number {
  return steady * units + growing * units ** 2;
}

export function sideOf(nose: Point): Point {
  return normalised(cross(nose, TOWARDS_VIEWER));
}

function staysOn(piece: PieceId, { kind }: Run): boolean {
  return kind === 'kept' || (kind === 'aimed' && (piece === 'module' || piece === 'cover'));
}

function attached({ nose, focus }: PoseReading, piece: PieceId): Point {
  const [along, side] = PIECE_PIVOTS[piece];
  return sum(scaled(nose, along - focus), scaled(sideOf(nose), side));
}

export function pieceAt(piece: PieceId, unit: number, run: Run): PieceReading {
  const { moment, along, side, spread, turnDeg, gone, anchor } = DEPARTURES[piece];
  const pose = poseAt(unit, run);
  const left = momentUnit(moment);
  const units = unit - left;
  if (units <= 0 || staysOn(piece, run)) {
    const at = attached(pose, piece);
    return { state: 'on', at, nose: pose.nose, turn: 0, spread: 0, fade: 1 };
  }
  const { nose } = poseAt(left, run);
  const [pivotAlong, pivotSide] = PIECE_PIVOTS[piece];
  return {
    state: units < gone ? 'away' : 'gone',
    at: sum(
      scaled(pose.nose, anchor - pose.focus),
      scaled(nose, pivotAlong - anchor - driftOf(along, units)),
      scaled(sideOf(nose), pivotSide + driftOf(side, units)),
    ),
    nose,
    turn: toRadians(turnDeg * units),
    spread: driftOf(spread, units),
    fade: 1 - smoothstep(units, FADE_FROM * gone, gone),
  };
}

export function piecesAt(unit: number, run: Run): Readonly<Record<PieceId, PieceReading>> {
  return Object.fromEntries(PIECE_IDS.map((piece) => [piece, pieceAt(piece, unit, run)])) as Record<
    PieceId,
    PieceReading
  >;
}

const START_ORDER = { e2047: 0, e2062: 1, e2061: 2, e2059: 3 } as const;
const START_GAP = 0.12;
const FULL_BEFORE = 1;

function engineAt(seconds: number, order: number): number {
  if (seconds >= MOMENTS.liftoff) return coreFlow(seconds) / FULL_FLOW;
  return smoothstep(seconds, MOMENTS.engines + order * START_GAP, -FULL_BEFORE);
}

const PLUME = { most: 5, heightKm: 25 } as const;
const BURN_EDGE = 0.1;
const RAISE_HALF = 0.15;

function burnBetween(unit: number, from: number, to: number): number {
  return smoothstep(unit, from, from + BURN_EDGE) * (1 - smoothstep(unit, to - BURN_EDGE, to));
}

function airHeat(heightKm: number, speedKmh: number): number {
  return airShare(heightKm) * speedKmh ** 3;
}

const HOTTEST = Math.max(
  ...Array.from({ length: ENTRY[ENTRY.length - 1][0] }, (_, since) => {
    const { heightKm, speedKmh } = entryAt(since);
    return airHeat(heightKm, speedKmh);
  }),
);

function heatAt(seconds: number, { kind }: Run): number {
  if (kind !== 'flight' || seconds < MOMENTS.air) return 0;
  const { heightKm, speedKmh } = entryAt(seconds - MOMENTS.air);
  return airHeat(heightKm, speedKmh) / HOTTEST;
}

export function fireAt(unit: number, run: Run): FireReading {
  const seconds = secondsAt(unit, run);
  const { heightKm } = placeAt(seconds, run);
  const raise = momentUnit('raise');
  const flies = run.kind !== 'kept';
  const { e2047, e2059, e2062, e2061 } = START_ORDER;
  return {
    engines: [
      engineAt(seconds, e2047),
      engineAt(seconds, e2059),
      engineAt(seconds, e2062),
      engineAt(seconds, e2061),
    ],
    boosters: boosterThrottle(seconds),
    upper: flies
      ? Math.max(
          burnBetween(unit, raise - RAISE_HALF, raise + RAISE_HALF),
          burnBetween(unit, momentUnit('swing'), momentUnit('swingEnd')),
        )
      : 0,
    orion: flies ? burnBetween(unit, momentUnit('push'), momentUnit('pushEnd')) : 0,
    spread: 1 + PLUME.most * (1 - Math.exp(-Math.max(0, heightKm) / PLUME.heightKm)),
    heat: heatAt(seconds, run),
    boosterLeft: boosterLeft(seconds),
    hollowRadius: hollowRadius(seconds),
  };
}

const ARMS = { from: 11.4, to: 12.6 } as const;
const WATER = { from: 10.4, to: 11 } as const;
const VAPOUR = { from: 11, to: 13 } as const;

export function padAt(unit: number, run: Run): PadReading {
  const seconds = secondsAt(unit, run);
  const { heightKm, downrangeKm } = placeAt(seconds, run);
  const home = run.kind === 'flight' && seconds >= MOMENTS.air;
  return {
    arms: smoothstep(unit, ARMS.from, ARMS.to),
    water: smoothstep(unit, WATER.from, WATER.to),
    vapour: 1 - smoothstep(unit, VAPOUR.from, VAPOUR.to),
    groundX: home ? 0 : -downrangeKm * METRES_PER_KM,
    groundY: (home ? SEA_Y : GROUND_Y) - heightKm * METRES_PER_KM,
  };
}

const DROGUE_OPENS = 0.3;
const MAIN_STAGES = { half: 0.4, share: 0.35, full: 1.2 } as const;

function mainsAt(units: number): number {
  const { half, share, full } = MAIN_STAGES;
  return share * smoothstep(units, 0, half) + (1 - share) * smoothstep(units, half, full);
}

export function chutesAt(unit: number, run: Run): ChuteReading {
  if (run.kind !== 'flight') return { drogues: 0, mains: 0, slack: 0 };
  const drogues = momentUnit('drogues');
  const mains = momentUnit('mains');
  const splash = momentUnit('splash');
  return {
    drogues: unit < mains ? smoothstep(unit, drogues, drogues + DROGUE_OPENS) : 0,
    mains: mainsAt(unit - mains),
    slack: clamp(unit - splash, 0, 1),
  };
}

export function wingsAt(unit: number, run: Run): number {
  if (run.kind === 'kept') return 0;
  return smoothstep(unit, momentUnit('wings'), momentUnit('wingsOpen'));
}
