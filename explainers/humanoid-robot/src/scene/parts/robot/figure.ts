import { Group, Object3D } from 'three';
import { SEGMENT_IDS } from '../../../ids';
import type { Point, SegmentId } from '../../../ids';
import { BAY, PART_ROD_EYE } from '../../../model/layout';
import type { BodyLabelId, FixedLabelId } from '../types';
import type { FigureMount, RobotRole } from './kit';

type LabelPlace = readonly [segment: SegmentId, local: Point];

const HALF = 0.5;
const HEAD_FRONT: Point = [0, 0.12, 0.08];

const BODY_LABEL_PLACES: Readonly<Record<BodyLabelId, LabelPlace>> = {
  head: ['head', HEAD_FRONT],
  neck: ['neck', [0, 0.035, 0.03]],
  chest: ['chest', [0, 0.3, 0.13]],
  battery: ['chest', [0, 0.22, 0.05]],
  computer: ['chest', [0, 0.12, 0.05]],
  shoulderActuator: ['rightUpperArm', [-0.03, 0, 0]],
  elbowActuator: ['rightUpperArm', [0, -0.16, -0.035]],
  forearmActuators: ['rightForearm', [0, -0.12, 0.03]],
  wristActuator: ['rightForearm', [0, -0.22, 0]],
  cables: ['rightHand', [0, -0.04, 0.02]],
  hand: ['rightHand', [-0.02, -0.06, 0]],
  fingertips: ['rightIndex3', [0, -0.02, 0]],
  hipActuator: ['rightThigh', [-0.06, -0.04, 0]],
  kneeMotor: ['rightThigh', [0, -0.14, -0.065]],
  rollerScrew: ['rightThigh', [0, -0.24, -0.06]],
  actuatorRod: ['rightThigh', [0, -0.33, -0.05]],
  kneeLinkage: ['rightThigh', [0, -0.38, -0.08]],
  ankleActuators: ['rightShin', [0, -0.2, -0.05]],
  foot: ['rightFoot', [0, -0.1, 0.06]],
  toe: ['rightToe', [0, 0, 0.03]],
};

const FIXED_LABEL_PLACES: Readonly<Partial<Record<FixedLabelId, LabelPlace>>> = {
  kneeBay: [
    'rightThigh',
    [BAY.upperPin[0], BAY.upperPin[1] + PART_ROD_EYE[1] * HALF, BAY.upperPin[2]],
  ],
  lightStrip: ['head', HEAD_FRONT],
};

export interface Figure {
  readonly group: Group;
  readonly segments: ReadonlyMap<SegmentId, Group>;
}

export function segmentFigure(): Figure {
  const group = new Group();
  const segments = new Map(SEGMENT_IDS.map((id) => [id, new Group()]));
  segments.forEach((segment) => group.add(segment));
  return { group, segments };
}

function segmentOf(figure: Figure, id: SegmentId): Group {
  return figure.segments.get(id) ?? figure.group;
}

export function mountOn(figure: Figure, role: RobotRole): FigureMount {
  const groups = new Map<SegmentId, Group>();
  return {
    role,
    group: figure.group,
    segment(id) {
      const known = groups.get(id);
      if (known) return known;
      const child = new Group();
      segmentOf(figure, id).add(child);
      groups.set(id, child);
      return child;
    },
  };
}

function anchorAt(figure: Figure, [segment, [x, y, z]]: LabelPlace): Object3D {
  const anchor = new Object3D();
  anchor.position.set(x, y, z);
  segmentOf(figure, segment).add(anchor);
  return anchor;
}

export function bodyLabelsOf(
  figure: Figure,
  given: ReadonlyMap<BodyLabelId, Object3D>,
): Map<BodyLabelId, Object3D> {
  const ids = Object.keys(BODY_LABEL_PLACES) as BodyLabelId[];
  const missing = ids.filter((id) => !given.has(id));
  return new Map([
    ...missing.map((id): [BodyLabelId, Object3D] => [id, anchorAt(figure, BODY_LABEL_PLACES[id])]),
    ...given,
  ]);
}

export function fixedLabelsOf(
  figure: Figure,
  given: ReadonlyMap<FixedLabelId, Object3D>,
): Map<FixedLabelId, Object3D> {
  const places = Object.entries(FIXED_LABEL_PLACES) as [FixedLabelId, LabelPlace][];
  const missing = places.filter(([id]) => !given.has(id));
  return new Map([
    ...missing.map(([id, place]): [FixedLabelId, Object3D] => [id, anchorAt(figure, place)]),
    ...given,
  ]);
}
