import { Vector3 } from 'three';
import type { Mesh } from 'three';
import { lerp, smoothstep } from '@core/math';
import type { AssemblyState, Point, TrailPoint } from '../../ids';
import { ROUTE } from '../../theme';
import { LAYERS } from '../constants';
import type { PartContext, SceneUnit } from './context';
import { Ribbon, refined } from './ribbon';

const FINE = 5;
const HALF = 24;
const POINTS = (HALF - 1) * FINE + 1;
const DASHES_PER_POINT = 2.4;
const LOOK = { power: 0.62, pixels: 1.05 } as const;
const UNDER_PARACHUTES = 0.16;
const WIDEST_TURN = 2;
const BENT = { from: 0.04, to: 0.3 } as const;
const LEAST_REACH = 1e-3;

interface Leg {
  readonly points: readonly Point[];
  readonly strengths: readonly number[];
}

function legOf(trail: readonly TrailPoint[], nearest: number): Leg {
  const reaches = trail.map(({ at }) => Math.max(LEAST_REACH, Math.hypot(...at)));
  const turns = trail.map(({ at }) => new Vector3(...at).normalize());
  const ways = refined(
    turns.map(({ x, y, z }): Point => [x, y, z]),
    FINE,
  ).map((way) => new Vector3(...way).normalize());
  const seen = trail.map((point) => Number(point.seen));
  const between = (step: number, values: readonly number[]) => {
    const from = Math.min(Math.floor(step / FINE), HALF - 2);
    return lerp(values[from], values[from + 1], step / FINE - from);
  };
  const jumps = (step: number) => {
    const from = Math.floor(step / FINE);
    return step % FINE > 0 && turns[from].angleTo(turns[from + 1]) > WIDEST_TURN;
  };
  const farness = reaches.map(Math.log);
  return {
    points: ways.map((way, step) => {
      const { x, y, z } = way.clone().multiplyScalar(Math.exp(between(step, farness)));
      return [x, y, z];
    }),
    strengths: ways.map((way, step) => {
      if (jumps(step)) return 0;
      const bent = smoothstep(way.angleTo(turns[nearest]), BENT.from, BENT.to);
      return between(step, seen) * (1 - bent);
    }),
  };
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
    setState({ show, map, trail, chutes }: AssemblyState) {
      ribbon.mesh.visible = show.path && map === null;
      if (!ribbon.mesh.visible) return;
      ribbon.power.value = lerp(1, UNDER_PARACHUTES, Math.max(chutes.drogues, chutes.mains));
      const look = { ...LOOK, tone: ROUTE.real };
      const flown = legOf(trail.slice(0, HALF), HALF - 1);
      const coming = legOf(trail.slice(HALF), 0);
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
