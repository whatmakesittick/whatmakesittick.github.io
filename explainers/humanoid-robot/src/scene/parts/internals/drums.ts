import type { BufferGeometry } from 'three';
import { STRUCTURE_GROUP } from '@core/scene/materials';
import type { Point, SegmentId } from '../../../ids';
import { SIDE_IDS } from '../../../ids';
import type { MaterialGroup } from '../context';
import { DRUM, drumGeometry } from './actuatorShapes';
import type { Axis } from './shapes';
import { block, merged, placed } from './shapes';

export type RotaryDesign = keyof typeof DRUM;

export type DrumSpec = readonly [
  segment: SegmentId,
  group: MaterialGroup,
  design: RotaryDesign,
  at: Point,
  axis: Axis,
  flip?: boolean,
];

export interface DrumBatch {
  readonly key: string;
  readonly segment: SegmentId;
  readonly group: MaterialGroup;
  readonly design: RotaryDesign;
  readonly geometry: BufferGeometry;
}

const BATTERY = { size: [0.22, 0.27, 0.115], centre: [0, 0.235, 0.0175] } as const;
const COMPUTER = { size: [0.15, 0.09, 0.012], centre: [0, 0.31, 0.081] } as const;
const FIN_COUNT = 9;
export const HIP_HALF_SPAN = 0.09;
export const HIP_YAW_Y = 0.069;
const HIP_ROLL_Z = -0.036;

export const DRUM_SPECS: readonly DrumSpec[] = [
  ['chest', STRUCTURE_GROUP, 'rotary180', [0, 0.14, -0.07], 'z'],
  ['pelvis', STRUCTURE_GROUP, 'rotary110', [0, 0.145, -0.01], 'y'],
  ...SIDE_IDS.flatMap((side): DrumSpec[] => {
    const s = side === 'right' ? -1 : 1;
    const arm = `${side}UpperArm` as const;
    return [
      ['chest', 'shoulderActuator', 'rotary110', [s * 0.183, 0.391, 0], 'x', side === 'right'],
      [arm, 'shoulderActuator', 'rotary110', [0, -0.004, 0], 'z'],
      [arm, 'shoulderActuator', 'rotary110', [0, -0.08, 0], 'y', true],
      ['pelvis', 'hipActuator', 'rotary110', [s * HIP_HALF_SPAN, HIP_YAW_Y, 0], 'y', true],
      ['pelvis', 'hipActuator', 'rotary180', [s * HIP_HALF_SPAN, 0, HIP_ROLL_Z], 'z'],
    ];
  }),
];

function drum([, , design, at, axis, flip]: DrumSpec): BufferGeometry {
  const geometry = drumGeometry(DRUM[design]);
  if (flip) geometry.rotateX(Math.PI);
  return placed(geometry, at, axis);
}

export function* drumBatches(): Generator<void, DrumBatch[], void> {
  const keyed = new Map<string, DrumSpec[]>();
  DRUM_SPECS.forEach((spec) => {
    const key = spec.slice(0, 3).join('|');
    keyed.set(key, [...(keyed.get(key) ?? []), spec]);
  });
  const batches: DrumBatch[] = [];
  for (const [key, specs] of keyed) {
    const [[segment, group, design]] = specs;
    batches.push({ key, segment, group, design, geometry: merged(specs.map(drum)) });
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
    ...[-1, 1].map((s) =>
      block([0.03, 0.016, 0.02], [x + s * 0.06, y + h / 2 + 0.008, z + 0.03], 0.004),
    ),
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
