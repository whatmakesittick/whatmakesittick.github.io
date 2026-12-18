import { CylinderGeometry, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import type { Point } from '../../../ids';
import { GEAR_SEGMENTS, WHEEL_RADIUS_M } from '../../../model/layout';
import { lerp } from '@core/math';
import { runNow } from '@core/scene/pacing';
import { chordAround, halfThickness } from './foil';
import { surfaceGeometry } from './surface';
import type { SurfaceSpec } from './surface';
import { MAIN_SPAT, SPAT_LIFT_M } from './places';
import { merged, placed, tinted } from './tint';

const TYRE_TUBE_M = 0.055;
const TAIL_STRETCH = 1.7;
const HUB = { radius: 0.09, width: 0.075 } as const;
const NOSE_SPAT: Point = [0.22, 0.125, 0.07];
const STRUT = {
  rows: 3,
  columns: 24,
  pitch: 0.3,
  ratio: 0.26,
  main: [0.24, 0.15],
  nose: [0.17, 0.13],
} as const;
const ROOT_INSET = { main: 0.15, nose: 0 } as const;
const COLORS = { dark: '#17191d', tyre: '#101112', hub: '#8d939a' } as const;

export interface GearPaints {
  readonly white: string;
}

function strutSpec(from: Point, to: Point, [root, foot]: readonly [number, number]): SurfaceSpec {
  const start = new Vector3(...from);
  const axis = new Vector3(...to).sub(start);
  const along = axis.clone().normalize();
  const forward = new Vector3(1, 0, 0).addScaledVector(along, -along.x).normalize();
  const across = new Vector3().crossVectors(along, forward);
  const at = new Vector3();
  return {
    rows: STRUT.rows,
    columns: STRUT.columns,
    point(u, v) {
      const { chord, side } = chordAround(v);
      const length = lerp(root, foot, u);
      at.copy(start)
        .addScaledVector(axis, u)
        .addScaledVector(forward, (STRUT.pitch - chord) * length)
        .addScaledVector(across, side * STRUT.ratio * halfThickness(chord) * length);
      return [at.x, at.y, at.z];
    },
    chart: () => [0, 0],
    shade: () => 1,
  };
}

function strut(
  from: Point,
  to: Point,
  chords: readonly [number, number],
  color: string,
): BufferGeometry {
  return tinted(runNow(surfaceGeometry(strutSpec(from, to, chords))), color);
}

function teardrop(centre: Point, [x, y, z]: Point, color: string): BufferGeometry {
  const geometry = new SphereGeometry(1, 28, 16);
  const positions = geometry.getAttribute('position');
  for (let i = 0; i < positions.count; i += 1) {
    const along = positions.getX(i);
    if (along < 0) positions.setX(i, along * TAIL_STRETCH);
  }
  geometry.scale(x, y, z);
  geometry.computeVertexNormals();
  return tinted(placed(geometry, centre), color);
}

function wheel(axle: Point, spat: string, size: Point): BufferGeometry[] {
  const hub = new CylinderGeometry(HUB.radius, HUB.radius, HUB.width, 20);
  hub.rotateX(Math.PI / 2);
  return [
    tinted(
      placed(new TorusGeometry(WHEEL_RADIUS_M - TYRE_TUBE_M, TYRE_TUBE_M, 14, 36), axle),
      COLORS.tyre,
    ),
    tinted(placed(hub, axle), COLORS.hub),
    teardrop([axle[0], axle[1] + SPAT_LIFT_M, axle[2]], size, spat),
  ];
}

function inward(from: Point, to: Point, distance: number): Point {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  return [0, 1, 2].map(
    (axis) => from[axis] + ((from[axis] - to[axis]) / length) * distance,
  ) as unknown as Point;
}

export function gearGeometry(paints: GearPaints): BufferGeometry {
  const [nose, ...mains] = GEAR_SEGMENTS;
  const parts = [
    strut(inward(nose.from, nose.to, ROOT_INSET.nose), nose.to, STRUT.nose, COLORS.dark),
    ...wheel(nose.to, COLORS.dark, NOSE_SPAT),
  ];
  mains.forEach(({ from, to }) => {
    parts.push(
      strut(inward(from, to, ROOT_INSET.main), to, STRUT.main, paints.white),
      ...wheel(to, paints.white, MAIN_SPAT),
    );
  });
  return merged(parts);
}
