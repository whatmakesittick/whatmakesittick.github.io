import { clamp, toRadians } from '@core/math';
import { PIECE_KIND_IDS } from '../ids';
import type { Direction, PieceKind, PieceReading, Point, WindId } from '../ids';
import { BLOCK } from './layout';
import { GRAVITY, KMH_PER_MS, toMetres, toUnits } from './scale';
import { valueAt } from './tables';
import type { Knot, Knots } from './tables';

interface Wind {
  readonly towardDeg: number;
  readonly kmh: number;
}

interface Piece {
  readonly fromM: number;
  readonly toM: number;
  readonly bubbles: number;
  readonly thread?: boolean;
}

export const WINDS: Readonly<Record<WindId, Wind>> = {
  trade: { towardDeg: 225, kmh: 24 },
  southwest: { towardDeg: 35, kmh: 12 },
};

export const PIECE_RANGE = { min: 0, max: 100, step: 1 } as const;

export const PIECES: Readonly<Record<PieceKind, Piece>> = {
  spatter: { fromM: 1, toM: 0.1, bubbles: 0.45 },
  cinder: { fromM: 0.064, toM: 0.01, bubbles: 0.75 },
  pumice: { fromM: 0.02, toM: 0.01, bubbles: 0.88 },
  reticulite: { fromM: 0.03, toM: 0.015, bubbles: 0.98 },
  hair: { fromM: 2e-4, toM: 8e-5, bubbles: 0, thread: true },
};

const GLASS_KG_M3 = 2700;
const AIR = { kgM3: 1.05, viscosity: 1.8e-5 } as const;
const CLOUD_RISE_MS = 20;
const FOOT_M = 60;
const FIRST_GUESS_MS = 5;
const ROUNDS = 60;

const RELEASE_KNOTS: Knots = [
  [2, 3800],
  [4.5, 3500],
  [6, 3000],
  [9.2, 2200],
  [23, 700],
  [40, 300],
].map(([speed, height]): Knot => [Math.log(speed), height]);

function lumpDrag(reynolds: number): number {
  return Math.max((24 / reynolds) * (1 + 0.15 * reynolds ** 0.687), 1);
}

function threadDrag(reynolds: number): number {
  return 1 + 10 * reynolds ** (-2 / 3);
}

function fallSpeed(sizeM: number, { bubbles, thread }: Piece): number {
  const density = GLASS_KG_M3 * (1 - bubbles);
  const drag = thread ? threadDrag : lumpDrag;
  const shape = thread ? Math.PI / 2 : 4 / 3;
  let speed = FIRST_GUESS_MS;
  for (let round = 0; round < ROUNDS; round += 1) {
    const reynolds = (AIR.kgM3 * speed * sizeM) / AIR.viscosity;
    const next = Math.sqrt((shape * GRAVITY * sizeM * density) / (drag(reynolds) * AIR.kgM3));
    speed = (speed + next) / 2;
  }
  return speed;
}

function kindAt(step: number): readonly [kind: PieceKind, share: number] {
  const place =
    (clamp(step, PIECE_RANGE.min, PIECE_RANGE.max) / PIECE_RANGE.max) * PIECE_KIND_IDS.length;
  const index = Math.min(PIECE_KIND_IDS.length - 1, Math.floor(place));
  return [PIECE_KIND_IDS[index], place - index];
}

export function windDirection(wind: WindId): Direction {
  const toward = toRadians(WINDS[wind].towardDeg);
  return [Math.sin(toward), 0, -Math.cos(toward)];
}

export function windMs(wind: WindId): number {
  return WINDS[wind].kmh / KMH_PER_MS;
}

export function blockEdgeM(wind: WindId): number {
  const [x, , z] = windDirection(wind);
  const eastWest = (x > 0 ? BLOCK.east : BLOCK.west) / x;
  const northSouth = (z > 0 ? BLOCK.south : BLOCK.north) / z;
  return toMetres(Math.min(eastWest, northSouth));
}

export function downwindPoint(wind: WindId, metres: number): Point {
  const [x, , z] = windDirection(wind);
  return [x * toUnits(metres), 0, z * toUnits(metres)];
}

export function pieceAt(step: number, wind: WindId): PieceReading {
  const [kind, share] = kindAt(step);
  const piece = PIECES[kind];
  const sizeM = piece.fromM * (piece.toM / piece.fromM) ** share;
  const speedMs = fallSpeed(sizeM, piece);
  const releaseM = valueAt(RELEASE_KNOTS, Math.log(speedMs));
  const seconds = releaseM / CLOUD_RISE_MS + releaseM / speedMs;
  const landsM = FOOT_M + windMs(wind) * seconds;
  return { kind, sizeM, speedMs, landsM, seconds, onBlock: landsM < blockEdgeM(wind) };
}
