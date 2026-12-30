import type { Mesh } from 'three';
import { smoothstep } from '@core/math';
import type { AssemblyState, PieceId, Point, TrailPoint } from '../../ids';
import { MOMENTS } from '../../model/moments';
import { BOOSTER, CABIN, CORE, MODULE, TOWER, UPPER } from '../../model/scale';
import { scaled } from '../../model/vectors';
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
const LEAVING_S = { from: 13, to: 26 } as const;
const FEET: readonly Readonly<{ piece: PieceId; at: number }>[] = [
  { piece: 'core', at: 0 },
  { piece: 'upper', at: UPPER.span[0] },
  { piece: 'module', at: MODULE.engine[0] },
];
const CLOSE_M = 0.5;
const HERE: Point = [0, 0, 0];
const FLAME_M = { boosters: 110, engines: 60, upper: 16, orion: 9, grows: 4 } as const;
const ROUNDED = 0.7;

interface Leg {
  readonly points: readonly Point[];
  readonly strengths: readonly number[];
}

interface Hull {
  readonly foot: number;
  readonly tip: number;
  readonly girth: number;
}

function hullOf({ pieces, pose, show }: AssemblyState): Hull {
  const isSeen = (piece: PieceId) => show.gone || pieces[piece].state === 'on';
  const foot = FEET.find(({ piece }) => isSeen(piece))?.at ?? CABIN.span[0];
  const tip = isSeen('tower') ? TOWER.span[1] : CABIN.span[1];
  const single = isSeen('core') ? CORE.radius : UPPER.radius;
  const girth = show.gone ? BOOSTER.offset + BOOSTER.radius : single;
  return { foot: foot - pose.focus, tip: tip - pose.focus, girth };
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

function legOf(fromVehicle: readonly TrailPoint[], end: number, flame: number): Leg {
  const near = fromVehicle.map(({ at }) => at).slice(0, NEAREST);
  const last = near[near.length - 1] ?? HERE;
  const missing = Array.from({ length: NEAREST - near.length }, () => last);
  const points = refined([HERE, ...near, ...missing], FINE);
  const strengths = points.map((point) => {
    const reach = Math.hypot(...point);
    return smoothstep(reach, end, end + flame) * (1 - smoothstep(reach, FADES_M.from, FADES_M.to));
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
      const { foot, tip, girth } = hullOf(state);
      const { uFoot, uTip, uGirth } = ribbon.hull;
      uGirth.value = girth;
      uFoot.value.set(...scaled(nose, foot + ROUNDED * girth));
      uTip.value.set(...scaled(nose, tip - ROUNDED * girth));
      const flown = legOf(trail.slice(0, HALF).toReversed(), -foot, flameLength(state));
      const coming = legOf(trail.slice(HALF), 0, CLOSE_M);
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
