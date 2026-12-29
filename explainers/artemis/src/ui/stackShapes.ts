import { BOOSTER, CABIN, CONE, CORE, ENGINE, FULL_MASS, MODULE, TOWER, UPPER } from '../model';
import type { Span } from '../model';
import type { MassPartId, MassReading } from '../ids';
import { THEME } from '../theme';

export const DRAWING = { width: 96, height: 260 } as const;

const CENTRE = DRAWING.width / 2;
const MARGIN = 3;
const LOWEST = BOOSTER.span[0];
const HIGHEST = TOWER.span[1];
const SCALE = (DRAWING.height - 2 * MARGIN) / (HIGHEST - LOWEST);
const PRECISION = 100;

const WALL = 0.42;
const UPPER_DOME = 1.1;

export const STACK_PIECES = ['boosters', 'core', 'upper', 'module', 'tower', 'cabin'] as const;
export type StackPiece = (typeof STACK_PIECES)[number];

export const HARDWARE: Readonly<Record<StackPiece, MassPartId>> = {
  boosters: 'boosterShells',
  core: 'core',
  upper: 'upper',
  module: 'module',
  tower: 'tower',
  cabin: 'cabin',
};

type Corner = readonly [side: number, along: number];
type Silhouette = readonly Corner[];

const BOOSTER_SHAPE: Silhouette = [
  [1.5, BOOSTER.span[0]],
  [1, 1.3],
  [2.35, 1.3],
  [BOOSTER.radius, 3.6],
  [BOOSTER.radius, 47.6],
  [1.15, 50.8],
  [0.25, BOOSTER.span[1]],
];

const ENGINE_SHAPE: Silhouette = [
  [ENGINE.radius, CORE.engines[0]],
  [0.95, 1.8],
  [0.45, 3.4],
  [0.45, CORE.engineSection[0]],
];

const CORE_SHAPE: Silhouette = [
  [CORE.radius, CORE.engineSection[0]],
  [CORE.radius, CONE.span[0]],
  [CONE.topRadius, CONE.span[1]],
];

const UPPER_SHAPE: Silhouette = [
  [0.95, UPPER.span[0]],
  [0.35, 66.2],
  [1.9, 66.8],
  [1.9, 69.6],
  [UPPER.radius, 70.4],
  [UPPER.radius, UPPER.ring[0]],
  [UPPER.ringRadius, UPPER.ring[0]],
  [UPPER.ringRadius, UPPER.ring[1]],
];

const MODULE_SHAPE: Silhouette = [
  [0.75, MODULE.engine[0]],
  [0.4, MODULE.engine[1]],
  [MODULE.bottomRadius, MODULE.body[0]],
  [MODULE.topRadius, MODULE.body[1]],
];

const TOWER_SHAPE: Silhouette = [
  [TOWER.bottomRadius, TOWER.span[0]],
  [2.5, 85],
  [1.7, 87.6],
  [0.8, 90],
  [TOWER.topRadius, 91],
  [TOWER.topRadius, 97],
  [0.1, TOWER.span[1]],
];

const CABIN_SHAPE: Silhouette = [
  [2.2, CABIN.span[0]],
  [CABIN.bottomRadius, 83.7],
  [CABIN.topRadius, CABIN.span[1]],
];

const PROPELLANT: Span = [BOOSTER.segments[0], BOOSTER.star[1]];
const PROPELLANT_RADIUS = BOOSTER.radius - WALL;

export interface Tank {
  readonly piece: StackPiece;
  readonly span: Span;
  readonly radius: number;
  readonly dome: number;
  readonly color: string;
  readonly holds: MassPartId;
}

export const TANKS: readonly Tank[] = [
  {
    piece: 'core',
    span: CORE.hydrogen,
    radius: CORE.radius - WALL,
    dome: CORE.hydrogenDome,
    color: THEME.hydrogen,
    holds: 'hydrogen',
  },
  {
    piece: 'core',
    span: CORE.oxygen,
    radius: CORE.radius - WALL,
    dome: CORE.oxygenDome,
    color: THEME.oxygen,
    holds: 'oxygen',
  },
  {
    piece: 'upper',
    span: [70.6, 76.2],
    radius: UPPER.radius - WALL,
    dome: UPPER_DOME,
    color: THEME.hydrogen,
    holds: 'upperFuel',
  },
  {
    piece: 'upper',
    span: [67, 70],
    radius: 1.6,
    dome: UPPER_DOME,
    color: THEME.oxygen,
    holds: 'upperFuel',
  },
  {
    piece: 'module',
    span: [MODULE.body[0] + WALL, MODULE.body[1] - WALL],
    radius: MODULE.bottomRadius - WALL,
    dome: WALL,
    color: THEME.mass,
    holds: 'moduleFuel',
  },
];

function round(value: number): number {
  return Math.round(value * PRECISION) / PRECISION;
}

function xOf(side: number): number {
  return round(CENTRE + side * SCALE);
}

export function yOf(along: number): number {
  return round(DRAWING.height - MARGIN - (along - LOWEST) * SCALE);
}

function closed(shape: Silhouette, offset = 0): string {
  const left = shape.map(([side, along]): Corner => [-side, along]).reverse();
  const points = [...shape, ...left].map(([side, along]) => `${xOf(offset + side)} ${yOf(along)}`);
  return `M${points.join('L')}Z`;
}

function pair(shape: Silhouette, offset: number): string {
  return closed(shape, -offset) + closed(shape, offset);
}

function across(along: number, radius: number): string {
  return `M${xOf(-radius)} ${yOf(along)}H${xOf(radius)}`;
}

function column(from: number, to: number): string {
  const [low, high] = [yOf(PROPELLANT[0]), yOf(PROPELLANT[1])];
  return `M${xOf(from)} ${low}V${high}H${xOf(to)}V${low}Z`;
}

export const OUTLINES: Readonly<Record<StackPiece, string>> = {
  boosters: pair(BOOSTER_SHAPE, BOOSTER.offset),
  core: pair(ENGINE_SHAPE, ENGINE.spacing) + closed(CORE_SHAPE) + across(CONE.span[0], CORE.radius),
  upper: closed(UPPER_SHAPE),
  module: closed(MODULE_SHAPE),
  tower: closed(TOWER_SHAPE),
  cabin: closed(CABIN_SHAPE),
};

export function tankOutline({ span: [bottom, top], radius, dome }: Tank): string {
  const [left, right] = [xOf(-radius), xOf(radius)];
  const [low, high] = [yOf(bottom + dome), yOf(top - dome)];
  const curve = `${round(radius * SCALE)} ${round(dome * SCALE)} 0 0 1`;
  return `M${left} ${low}V${high}A${curve} ${right} ${high}V${low}A${curve} ${left} ${low}Z`;
}

export function levelOf(
  { span: [bottom, top], holds }: Tank,
  parts: MassReading['parts'],
): Readonly<Record<'y' | 'height', number>> {
  const share = parts[holds] / FULL_MASS[holds];
  const y = yOf(bottom + share * (top - bottom));
  return { y, height: round(yOf(bottom) - y) };
}

export function solidOutline(hollowRadius: number): string {
  const hollow = Math.min(
    (hollowRadius / BOOSTER.propellantRadius) * PROPELLANT_RADIUS,
    PROPELLANT_RADIUS,
  );
  return [-BOOSTER.offset, BOOSTER.offset]
    .map(
      (offset) =>
        column(offset - PROPELLANT_RADIUS, offset - hollow) +
        column(offset + hollow, offset + PROPELLANT_RADIUS),
    )
    .join('');
}
