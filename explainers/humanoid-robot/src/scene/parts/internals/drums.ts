import type { BufferGeometry } from 'three';
import { STRUCTURE_GROUP } from '@core/scene/materials';
import type { Point, SegmentId } from '../../../ids';
import { SIDE_IDS } from '../../../ids';
import type { MaterialGroup } from '../context';
import { DRUM, drumGeometry } from './actuatorShapes';
import type { Axis } from './shapes';
import { block, merged, placed } from './shapes';

export type RotaryDesign = keyof typeof DRUM;

export interface DrumSpec {
  readonly segment: SegmentId;
  readonly group: MaterialGroup;
  readonly design: RotaryDesign;
  readonly at: Point;
  readonly axis: Axis;
  readonly flip?: boolean;
}

export interface DrumBatch {
  readonly segment: SegmentId;
  readonly group: MaterialGroup;
  readonly design: RotaryDesign;
  readonly geometry: BufferGeometry;
  readonly centres: readonly Point[];
}

const BATTERY = { size: [0.22, 0.27, 0.115], centre: [0, 0.235, 0.0175] } as const;
const COMPUTER = { size: [0.15, 0.09, 0.012], centre: [0, 0.31, 0.081] } as const;
const FIN_COUNT = 9;
const HIP_HALF_SPAN = 0.09;
const HIP_ROLL_Z = -0.036;

export const DRUM_SPECS: readonly DrumSpec[] = [
  {
    segment: 'chest',
    group: STRUCTURE_GROUP,
    design: 'rotary180',
    at: [0, 0.14, -0.07],
    axis: 'z',
  },
  {
    segment: 'pelvis',
    group: STRUCTURE_GROUP,
    design: 'rotary110',
    at: [0, 0.145, -0.01],
    axis: 'y',
  },
  ...SIDE_IDS.flatMap((side): DrumSpec[] => {
    const s = side === 'right' ? -1 : 1;
    return [
      {
        segment: 'chest',
        group: 'shoulderActuator',
        design: 'rotary110',
        at: [s * 0.183, 0.391, 0],
        axis: 'x',
        flip: side === 'right',
      },
      {
        segment: `${side}UpperArm`,
        group: 'shoulderActuator',
        design: 'rotary110',
        at: [0, -0.004, 0],
        axis: 'z',
      },
      {
        segment: `${side}UpperArm`,
        group: 'shoulderActuator',
        design: 'rotary110',
        at: [0, -0.08, 0],
        axis: 'y',
        flip: true,
      },
      {
        segment: 'pelvis',
        group: 'hipActuator',
        design: 'rotary110',
        at: [s * 0.125, 0.08, 0],
        axis: 'y',
        flip: true,
      },
      {
        segment: 'pelvis',
        group: 'hipActuator',
        design: 'rotary180',
        at: [s * HIP_HALF_SPAN, 0, HIP_ROLL_Z],
        axis: 'z',
      },
    ];
  }),
];

function drum(spec: DrumSpec): BufferGeometry {
  const geometry = drumGeometry(DRUM[spec.design]);
  if (spec.flip) geometry.rotateX(Math.PI);
  return placed(geometry, spec.at, spec.axis);
}

export function* drumBatches(): Generator<void, DrumBatch[], void> {
  const keyed = new Map<string, DrumSpec[]>();
  DRUM_SPECS.forEach((spec) => {
    const key = `${spec.segment}|${spec.group}|${spec.design}`;
    keyed.set(key, [...(keyed.get(key) ?? []), spec]);
  });
  const batches: DrumBatch[] = [];
  for (const specs of keyed.values()) {
    const [{ segment, group, design }] = specs;
    batches.push({
      segment,
      group,
      design,
      geometry: merged(specs.map(drum)),
      centres: specs.map(({ at }) => at),
    });
    yield;
  }
  return batches;
}

export function batteryGeometry(): BufferGeometry {
  const [w, h, d] = BATTERY.size;
  const [x, y, z] = BATTERY.centre;
  const ribs = Array.from({ length: 5 }, (_, i) =>
    block([0.006, h * 0.86, 0.006], [x + (i - 2) * 0.042, y, z + d / 2 + 0.002], 0.002),
  );
  return merged([
    block([w, h, d], [x, y, z], 0.01),
    block([w + 0.008, 0.012, d + 0.008], [x, y + h / 2 - 0.004, z], 0.004),
    block([0.03, 0.016, 0.02], [x - 0.06, y + h / 2 + 0.008, z + 0.03], 0.004),
    block([0.03, 0.016, 0.02], [x + 0.06, y + h / 2 + 0.008, z + 0.03], 0.004),
    ...ribs,
  ]);
}

export function computerGeometry(): BufferGeometry {
  const [w, h, d] = COMPUTER.size;
  const [x, y, z] = COMPUTER.centre;
  const fins = Array.from({ length: FIN_COUNT }, (_, i) =>
    block(
      [0.0035, h * 0.82, 0.012],
      [x + (i - (FIN_COUNT - 1) / 2) * 0.014, y, z + d / 2 + 0.006],
      0.001,
    ),
  );
  return merged([block([w, h, d], [x, y, z], 0.004), ...fins]);
}

export const BATTERY_FRONT: Point = [-0.06, BATTERY.centre[1] - 0.04, 0.08];
export const COMPUTER_FRONT: Point = [0.04, COMPUTER.centre[1], 0.1];
