import type { Mesh } from 'three';
import type { AssemblyState, Point, TrailPoint } from '../../ids';
import { ROUTE } from '../../theme';
import { LAYERS } from '../constants';
import type { PartContext, SceneUnit } from './context';
import { Ribbon, refined } from './ribbon';

const FINE = 4;
const HALF = 24;
const POINTS = (HALF - 1) * FINE + 1;
const DASHES_PER_POINT = 2.4;
const LOOK = { power: 0.62, pixels: 1.05 } as const;
const HIDDEN: Point = [0, 0, 0];

function leg(points: readonly TrailPoint[]): readonly Point[] {
  const line = refined(
    points.map(({ at }) => at),
    FINE,
  );
  let last = HIDDEN;
  let started = false;
  const seen = (at: number) => points[Math.round(at / FINE)].seen;
  const first = line.findIndex((_, at) => seen(at));
  return line.map((point, at) => {
    if (seen(at)) {
      last = point;
      started = true;
    }
    if (started) return last;
    return first < 0 ? HIDDEN : line[first];
  });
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
    setState({ show, map, trail }: AssemblyState) {
      ribbon.mesh.visible = show.path && map === null;
      if (!ribbon.mesh.visible) return;
      const look = { ...LOOK, tone: ROUTE.real };
      ribbon.write(0, { ...look, points: leg(trail.slice(0, HALF)), shareAt: () => 0 });
      ribbon.write(1, {
        ...look,
        points: leg(trail.slice(HALF)),
        shareAt: () => 1,
        dashAt: (at) => 1 + (at / FINE) * DASHES_PER_POINT,
      });
    },
  };
}
