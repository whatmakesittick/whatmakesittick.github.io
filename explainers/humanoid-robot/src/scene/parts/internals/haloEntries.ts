import type { Matrix4, Object3D } from 'three';
import type { Side } from '../../../ids';
import { DRUM, LINEAR } from './actuatorShapes';
import { DRUM_SPECS } from './drums';
import { ellipsoid, onObject, onSegment } from './halo';
import type { HaloEntry } from './halo';
import { LINEAR_SETS, linearBasis } from './linear';
import type { LinearDesign } from './linear';

export interface KneeHalo {
  readonly side: Side;
  readonly actuator: Object3D | null;
}

function housingShape(design: LinearDesign): Matrix4 {
  const { radius, length } = LINEAR[design];
  return ellipsoid([0, -length / 2, 0], 'y', radius, length / 2);
}

export function haloEntries(knees: readonly KneeHalo[]): HaloEntry[] {
  const drums = DRUM_SPECS.map((spec): HaloEntry => ({
    design: spec.design,
    place: onSegment(
      spec.segment,
      ellipsoid(spec.at, spec.axis, DRUM[spec.design].radius, DRUM[spec.design].length / 2),
    ),
  }));
  const linear = LINEAR_SETS.flatMap((set) => {
    const shape = housingShape(set.design);
    return set.pins.map((pin): HaloEntry => ({
      design: set.design,
      place: (skeleton, out) => {
        linearBasis(skeleton, pin, out);
        out.multiply(shape);
        return true;
      },
    }));
  });
  const kneeShape = housingShape('linear8000');
  const kneeEntries = knees.map(({ side, actuator }): HaloEntry => ({
    design: 'linear8000',
    place: onObject(`${side}Thigh`, actuator, kneeShape),
  }));
  return [...drums, ...linear, ...kneeEntries];
}
