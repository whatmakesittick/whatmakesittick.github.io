import type { Mesh } from 'three';
import { smoothstep } from '@core/math';
import type { AssemblyState, Direction, PieceId, Point, TrailPoint } from '../../ids';
import { MOMENTS } from '../../model/moments';
import { BOOSTER, CABIN, CORE, MODULE, TOWER, UPPER } from '../../model/scale';
import { dot, scaled } from '../../model/vectors';
import { ROUTE } from '../../theme';
import { LAYERS } from '../constants';
import type { PartContext, SceneUnit } from './context';
import { Ribbon, refined } from './ribbon';

const FINE = 5;
const HALF = 24;
const NEAREST = 7;
const POINTS = NEAREST * FINE + 1;
const DASHES_PER_POINT = 2.4;
const LOOK = { power: 0.62, pixels: 1.05 } as const;
const FADES_M = { from: 150, to: 1100 } as const;
const MOON_NEAR_KM = { from: 49_000, to: 62_000 } as const;
const FALLING_KM = { from: 118, to: 200 } as const;
const LEAVING_S = { from: 2, to: 9 } as const;
const FEET: readonly Readonly<{ piece: PieceId; at: number }>[] = [
  { piece: 'core', at: 0 },
  { piece: 'upper', at: UPPER.span[0] },
  { piece: 'module', at: MODULE.engine[0] },
];
const CLOSE_M = 0.5;
const CLEAR = 1.2;
const FLAME_M = { boosters: 110, engines: 60, upper: 16, orion: 9, grows: 4 } as const;
const LEAST = 1e-3;
const ROUNDED = 0.7;

interface Leg {
  readonly points: readonly Point[];
  readonly strengths: readonly number[];
}

interface Leaving {
  readonly end: number;
  readonly girth: number;
  readonly flame: number;
}

type Ends = Readonly<Record<'flown' | 'coming', Leaving>>;

function endsOf(state: AssemblyState): Ends {
  const { pieces, pose, show } = state;
  const isSeen = (piece: PieceId) => show.gone || pieces[piece].state === 'on';
  const foot = FEET.find(({ piece }) => isSeen(piece))?.at ?? CABIN.span[0];
  const tip = isSeen('tower') ? TOWER.span[1] : CABIN.span[1];
  const single = isSeen('core') ? CORE.radius : UPPER.radius;
  const girth = show.gone ? BOOSTER.offset + BOOSTER.radius : single;
  return {
    flown: { end: pose.focus - foot, girth, flame: flameLength(state) },
    coming: { end: tip - pose.focus, girth, flame: CLOSE_M },
  };
}

function gapOf(way: Point, nose: Direction, { end, girth }: Leaving): number {
  const along = Math.abs(dot(way, nose)) / Math.max(CLOSE_M, Math.hypot(...way));
  const aside = Math.sqrt(Math.max(0, 1 - along * along));
  return Math.max(CLOSE_M, Math.min(end / Math.max(along, LEAST), girth / Math.max(aside, LEAST)));
}

function flameLength({ fire }: AssemblyState): number {
  const { boosters, engines, upper, orion, grows } = FLAME_M;
  return Math.max(
    boosters * Math.min(1, fire.boosters * grows),
    engines * Math.max(...fire.engines),
    upper * fire.upper,
    orion * fire.orion,
    CLOSE_M,
  );
}

function legOf(fromVehicle: readonly TrailPoint[], nose: Direction, leaving: Leaving): Leg {
  const [first] = fromVehicle;
  const gap = gapOf(first.at, nose, leaving);
  const start = scaled(first.at, gap / Math.max(CLOSE_M, Math.hypot(...first.at)));
  const near = fromVehicle
    .map(({ at }) => at)
    .filter((at) => Math.hypot(...at) > gap * CLEAR)
    .slice(0, NEAREST);
  const last = near[near.length - 1] ?? start;
  const missing = Array.from({ length: NEAREST - near.length }, () => last);
  const points = refined([start, ...near, ...missing], FINE);
  const strengths = points.map((point) => {
    const reach = Math.hypot(...point);
    return (
      smoothstep(reach, gap, gap + leaving.flame) *
      (1 - smoothstep(reach, FADES_M.from, FADES_M.to))
    );
  });
  return { points, strengths };
}

function strengthAt({ sky, place, seconds, run }: AssemblyState): number {
  const awayFromMoon = smoothstep(sky.moonKm, MOON_NEAR_KM.from, MOON_NEAR_KM.to);
  const leaving = smoothstep(seconds, LEAVING_S.from, LEAVING_S.to);
  const falling = run.kind === 'flight' && seconds > MOMENTS.module;
  const home = falling ? smoothstep(place.heightKm, FALLING_KM.from, FALLING_KM.to) : 1;
  return leaving * awayFromMoon * home;
}

export interface Trail extends SceneUnit {
  readonly mesh: Mesh;
}

export function buildTrail(context: PartContext): Trail {
  const ribbon = new Ribbon(context, [POINTS, POINTS], LAYERS.trail);
  ribbon.reached.value = 0.5;
  ribbon.mesh.name = 'trail';
  return {
    mesh: ribbon.mesh,
    setState(state: AssemblyState) {
      const { show, map, trail } = state;
      ribbon.power.value = strengthAt(state);
      ribbon.mesh.visible = show.path && map === null && ribbon.power.value > 0;
      if (!ribbon.mesh.visible) return;
      const look = { ...LOOK, tone: ROUTE.real };
      const { nose } = state.pose;
      const ends = endsOf(state);
      const { uFoot, uTip, uGirth } = ribbon.hull;
      uGirth.value = ends.flown.girth;
      uFoot.value.set(...scaled(nose, ROUNDED * uGirth.value - ends.flown.end));
      uTip.value.set(...scaled(nose, ends.coming.end - ROUNDED * uGirth.value));
      const flown = legOf(trail.slice(0, HALF).toReversed(), nose, ends.flown);
      const coming = legOf(trail.slice(HALF), nose, ends.coming);
      ribbon.write(0, {
        ...look,
        points: flown.points,
        shareAt: () => 0,
        strengthAt: (step) => flown.strengths[step],
      });
      ribbon.write(1, {
        ...look,
        points: coming.points,
        shareAt: () => 1,
        strengthAt: (step) => coming.strengths[step],
        dashAt: (step) => 1 + (step / FINE) * DASHES_PER_POINT,
      });
    },
  };
}
