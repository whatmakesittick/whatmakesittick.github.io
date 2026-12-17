import { CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import type { BufferGeometry } from 'three';
import type { Point } from '../../../ids';
import { GEAR_SEGMENTS, WHEEL_RADIUS_M } from '../../../model/layout';
import { alongSegment, merged, placed, tinted } from './tint';

const TYRE_TUBE_M = 0.055;
const HUB = { radius: 0.09, width: 0.075 } as const;
const SPAT = { length: 0.27, height: 0.16, width: 0.085, lift: 0.05 } as const;
const STRUT = { chord: 0.13, thickness: 0.065, segments: 20 } as const;
const MAIN_ROOT_INSET_M = 0.1;
const BLISTER = { length: 0.34, height: 0.13, width: 0.12, inset: 0.07 } as const;
const COLORS = { dark: '#17191d', tyre: '#101112', hub: '#8d939a' } as const;

export interface GearPaints {
  readonly white: string;
}

function strut(from: Point, to: Point, color: string): BufferGeometry {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const geometry = new CylinderGeometry(0.5, 0.5, length, STRUT.segments, 1, true);
  geometry.scale(STRUT.chord, 1, STRUT.thickness);
  return tinted(alongSegment(geometry, from, to), color);
}

function ellipsoid(centre: Point, [x, y, z]: Point, color: string): BufferGeometry {
  const geometry = new SphereGeometry(1, 28, 16);
  geometry.scale(x, y, z);
  return tinted(placed(geometry, centre), color);
}

function wheel(axle: Point, spat: string): BufferGeometry[] {
  const hub = new CylinderGeometry(HUB.radius, HUB.radius, HUB.width, 20);
  hub.rotateX(Math.PI / 2);
  return [
    tinted(
      placed(new TorusGeometry(WHEEL_RADIUS_M - TYRE_TUBE_M, TYRE_TUBE_M, 14, 36), axle),
      COLORS.tyre,
    ),
    tinted(placed(hub, axle), COLORS.hub),
    ellipsoid(
      [axle[0], axle[1] + SPAT.lift, axle[2]],
      [SPAT.length, SPAT.height, SPAT.width],
      spat,
    ),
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
  const parts = [strut(nose.from, nose.to, COLORS.dark), ...wheel(nose.to, COLORS.dark)];
  mains.forEach(({ from, to }) => {
    const side = Math.sign(from[2]);
    const blister: Point = [from[0], from[1] + BLISTER.inset, from[2] - side * BLISTER.inset];
    parts.push(
      strut(inward(from, to, MAIN_ROOT_INSET_M), to, paints.white),
      ellipsoid(blister, [BLISTER.length, BLISTER.height, BLISTER.width], paints.white),
      ...wheel(to, paints.white),
    );
  });
  return merged(parts);
}
