import { clamp, lerp, smoothstep } from '@core/math';
import type { AssemblyState, MachineState, ShotReading } from '../ids';
import { DESIGN_POINT, HALF_TRAVEL_M, MAX_LIFT_M } from '../model';
import { interpolateKnots } from '../model/knots';
import type { Knot } from '../model/knots';
import { FIRST_LIGHT, firstLightAt } from './geometry/firstLight';
import type { FirstLight } from './geometry/firstLight';
import type { ParticleState } from './parts/particles';
import { LEGS_LOST_AT } from './parts/plasma';
import type { PlasmaState } from './parts/plasma';

const SMALLEST_SIZE = 0.25;
const COOL_PINK = 0.6;
const FORMED_AT = 16;
const FIRST_LIGHT_SHARES: readonly Knot[] = [
  [4, 0.07],
  [5, FIRST_LIGHT.flash[1]],
  [7, FIRST_LIGHT.bands[0]],
  [11, FIRST_LIGHT.bands[1]],
  [12, FIRST_LIGHT.clearing[0]],
  [FORMED_AT, FIRST_LIGHT.clearing[1]],
];
const HOUSE_LIGHT_BACK_AT = 0.35;
const LOST_DIM = 0.55;
const LOST_GLOW = 2;
const LEAST_VISIBLE = 0.2;
const CHAMBER = { inside: 1.2, outside: 2.5, halfHeight: 1.45 } as const;
const CONTACT = {
  slipped: { height: 1.3, level: 1.8, warmsFrom: 0.6 * MAX_LIFT_M },
  resting: { height: -1.42, level: 0.45, coldAt: 0.5 * MAX_LIFT_M },
} as const;
const CHAMBER_ENVIRONMENT = { unlit: 1.5, lit: 0.22 } as const;

export interface Place {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface WallContact {
  readonly height: number;
  readonly level: number;
}

export interface ShownMachine extends MachineState {
  readonly gap: number;
}

const AT_REST: ShownMachine = {
  travel: { near: 0, far: 0 },
  nearShare: 1,
  cryostatShare: 0,
  ringMask: 1,
  gap: 0,
};

export function shownMachine(machine: MachineState, magnets: boolean): ShownMachine {
  if (!magnets) return AT_REST;
  return { ...machine, gap: machine.travel.far / HALF_TRAVEL_M };
}

function isSlipping({ lift }: ShotReading): boolean {
  return lift > 0;
}

function collapseOf(shot: ShotReading): number {
  return isSlipping(shot) ? clamp((1 - shot.size) / (1 - SMALLEST_SIZE), 0, 1) : 0;
}

function coolingOf(shot: ShotReading): number {
  return shot.phaseId === 'end' && !isSlipping(shot) ? 1 - shot.hue : 0;
}

function isLost({ lean }: ShotReading): boolean {
  return lean > 0;
}

function formedLight(shot: ShotReading): FirstLight {
  const cooling = coolingOf(shot);
  return {
    startUp: cooling * shot.edge * COOL_PINK,
    bands: 0,
    clearness: 1 - cooling,
    haze: FIRST_LIGHT.steadyHaze * shot.edge,
    edge: shot.edge,
    dim: clamp(shot.edge / HOUSE_LIGHT_BACK_AT, 0, 1),
  };
}

function lostLight(shot: ShotReading): FirstLight {
  const { fill, haze } = shot;
  const startUp = fill * LOST_GLOW;
  return { startUp, bands: 0, clearness: 0, haze, edge: 0, dim: startUp * LOST_DIM };
}

export function plasmaLight(shot: ShotReading): FirstLight {
  if (isLost(shot)) return lostLight(shot);
  if (shot.phase > FORMED_AT) return formedLight(shot);
  return firstLightAt(interpolateKnots(FIRST_LIGHT_SHARES, shot.phase));
}

export function plasmaParameters(shot: ShotReading, mask: number): PlasmaState {
  const { startUp, bands, clearness, haze, edge } = plasmaLight(shot);
  const isEnding = shot.phaseId === 'end' && !isSlipping(shot);
  return {
    startUp,
    bands,
    clearness,
    haze,
    edge,
    drift: shot.lift,
    collapse: collapseOf(shot),
    size: isEnding ? shot.size : 1,
    lean: shot.lean,
    legs: shot.phase > FORMED_AT ? shot.legs : 1,
    mask,
  };
}

export function flashShare({ fusionPower }: ShotReading): number {
  return fusionPower / DESIGN_POINT.fusion;
}

export function hasVisiblePlasma(shot: ShotReading): boolean {
  const { startUp, bands, edge } = plasmaLight(shot);
  const left = 1 - smoothstep(collapseOf(shot), 0.35, 1);
  return Math.max(startUp, bands, edge) * left > LEAST_VISIBLE;
}

export function hasVisibleLegs(shot: ShotReading): boolean {
  const left = 1 - smoothstep(shot.lift, 0, LEGS_LOST_AT);
  return hasVisiblePlasma(shot) && shot.legs * left > LEAST_VISIBLE;
}

export function wallContact(shot: ShotReading): WallContact {
  const { slipped, resting } = CONTACT;
  const { lift, wallGlow } = shot;
  if (isLost(shot)) return { height: resting.height, level: 0 };
  if (lift < resting.coldAt) {
    const left = 1 - smoothstep(lift, 0, resting.coldAt);
    return { height: resting.height, level: wallGlow * resting.level * left };
  }
  const arrived = smoothstep(lift, slipped.warmsFrom, MAX_LIFT_M);
  return { height: slipped.height, level: wallGlow * slipped.level * arrived };
}

export function particleParameters({ shot, pair }: AssemblyState): ParticleState {
  return {
    twist: shot.twist,
    path: pair.path,
    lap: pair.lap,
    contactGlow: pair.contactGlow,
  };
}

export function showsMeeting({ machine, view, reaction }: AssemblyState): boolean {
  return machine === 'half' && view.magnets && view.particles && reaction.stage !== 'idle';
}

export function isInChamber(
  { x, y, z }: Place,
  { view, machine }: Pick<AssemblyState, 'view' | 'machine'>,
): boolean {
  if (view.magnets && machine !== 'closed') return false;
  const radius = Math.hypot(x, z);
  return radius > CHAMBER.inside && radius < CHAMBER.outside && Math.abs(y) < CHAMBER.halfHeight;
}

export function chamberEnvironment({ shot, view }: Pick<AssemblyState, 'shot' | 'view'>): number {
  const glow = view.plasma ? plasmaLight(shot).dim : 0;
  return lerp(CHAMBER_ENVIRONMENT.unlit, CHAMBER_ENVIRONMENT.lit, glow);
}
