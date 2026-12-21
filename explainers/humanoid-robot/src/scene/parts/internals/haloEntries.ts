import type { Matrix4, Object3D } from 'three';
import { SIDE_IDS } from '../../../ids';
import { DRUM, LINEAR } from './actuatorShapes';
import { DRUM_SPECS } from './drums';
import { ellipsoid, onObject, onSegment } from './halo';
import type { HaloEntry } from './halo';
import { LINEAR_SETS, linearBasis } from './linear';
import type { LinearDesign } from './linear';

function housingShape(design: LinearDesign): Matrix4 {
  const { radius, length } = LINEAR[design];
  return ellipsoid([0, -length / 2, 0], 'y', radius, length / 2);
}

export function haloEntries(kneeActuators: readonly (Object3D | null)[]): HaloEntry[] {
  const kneeShape = housingShape('linear8000');
  return [
    ...DRUM_SPECS.map(([segment, , design, at, axis]) => ({
      design,
      place: onSegment(segment, ellipsoid(at, axis, DRUM[design].radius, DRUM[design].length / 2)),
    })),
    ...LINEAR_SETS.flatMap(({ design, pins }) => {
      const shape = housingShape(design);
      return pins.map((pin): HaloEntry => ({
        design,
        place: (skeleton, out) => {
          linearBasis(skeleton, pin, out);
          out.multiply(shape);
          return true;
        },
      }));
    }),
    ...kneeActuators.map((actuator, i) => ({
      design: 'linear8000' as const,
      place: onObject(`${SIDE_IDS[i]}Thigh`, actuator, kneeShape),
    })),
  ];
}
