import { Matrix4 } from 'three';
import { FULL_TURN } from '@core/math';
import { block } from '../../../geometry/repair/softBox';
import { drum, outline, pipe, plate, spot, turned } from '../../../geometry/repair/solids';
import type { Point2 } from '../../../geometry/repair/solids';
import { PUMP } from '../dimensions';
import { at, bolt, nameplate } from '../hardware';
import type { Parts } from '../looks';
import { TONE } from '../tones';
import { PUMP_AT, VALVE_AT, VALVE_ROOM } from './plumbing';

const QUARTER = FULL_TURN / 4;
const FLOOR = PUMP.base;
const MOTOR = { radius: 0.112, from: 0.13, to: 0.41 } as const;
const CASE = { back: 0.42, front: 0.553, inner: 0.205, outer: 0.222 } as const;
const WHEEL = { radius: 0.148, back: 0.446, hub: 0.036, height: 0.06, blades: 7 } as const;
const BLADE = { steps: 14, sweep: 1.25, thickness: 0.006 } as const;
const AXIS = spot([PUMP_AT.x, 0, PUMP_AT.z]);
const AXIS_BACK = AXIS.clone().invert();

function addMotor(parts: Parts): void {
  const { radius: r, from, to } = MOTOR;
  parts.add(
    'metal',
    turned(
      [
        [from, 0],
        [from, r * 0.8],
        [from + 0.02, r],
        [to - 0.02, r],
        [to, r * 0.9],
      ],
      40,
    ),
    TONE.steel,
    AXIS,
  );
  for (let i = 0; i < 24; i += 1) {
    const angle = (i / 24) * FULL_TURN;
    parts.add(
      'metal',
      block(0.005, 0.2, 0.026, 0.0015),
      TONE.aluminium,
      at(AXIS, [Math.sin(angle) * (r + 0.008), 0.27, Math.cos(angle) * (r + 0.008)], 0, angle),
    );
  }
  [0.4, 1.9, 3.5, 5].forEach((angle) =>
    parts.add(
      'metal',
      block(0.05, CASE.back - FLOOR, 0.022, 0.004),
      TONE.plate,
      at(
        AXIS,
        [Math.sin(angle) * 0.17, FLOOR + (CASE.back - FLOOR) / 2, Math.cos(angle) * 0.17],
        0,
        angle,
      ),
    ),
  );
}

function addCase(parts: Parts): void {
  const { back, front, inner, outer } = CASE;
  parts.add(
    'metal',
    turned(
      [
        [back, 0],
        [back, outer - 0.012],
        [back + 0.012, outer],
        [front, outer],
      ],
      64,
    ),
    TONE.aluminium,
    AXIS,
  );
  parts.add(
    'paint',
    turned(
      [
        [front, inner],
        [back + 0.03, inner],
        [back + 0.012, inner - 0.02],
        [back + 0.012, 0],
      ],
      64,
    ),
    TONE.lead,
    AXIS,
  );
  parts.add(
    'paint',
    turned(
      [
        [front, outer],
        [front, inner],
      ],
      64,
    ),
    TONE.cut,
    AXIS,
  );
  for (let i = 0; i < 12; i += 1) {
    const angle = ((i + 0.5) / 12) * FULL_TURN;
    const lug = at(AXIS, [Math.sin(angle) * (outer + 0.012), 0, Math.cos(angle) * (outer + 0.012)]);
    parts.add('metal', drum(0.014, 0.05, 14), TONE.steel, at(lug, [0, back + 0.02, 0]));
    bolt(parts, at(lug, [0, back + 0.07, 0]), 0.0085);
  }
}

function bladeOutline(): Point2[] {
  const edge = (side: number) =>
    Array.from({ length: BLADE.steps + 1 }, (_, i): Point2 => {
      const share = i / BLADE.steps;
      const reach = WHEEL.hub * 0.9 + (WHEEL.radius - WHEEL.hub * 0.9) * share;
      const angle = -BLADE.sweep * share ** 0.8 + (side * BLADE.thickness) / 2 / reach;
      return [Math.cos(angle) * reach, Math.sin(angle) * reach];
    });
  return [...edge(-1), ...edge(1).reverse()];
}

export function addWheel(parts: Parts, wheel: number, still: number): void {
  parts.on(wheel);
  parts.add('metal', drum(WHEEL.radius, 0.008, 56), TONE.bronze, at(AXIS, [0, WHEEL.back, 0]));
  parts.add(
    'metal',
    turned(
      [
        [WHEEL.back, WHEEL.hub * 1.5],
        [WHEEL.back + 0.03, WHEEL.hub],
        [WHEEL.back + 0.05, WHEEL.hub * 0.6],
        [WHEEL.back + 0.056, 0],
      ],
      24,
    ),
    TONE.brass,
    AXIS,
  );
  const blade = plate(outline(bladeOutline()), WHEEL.height, 0.0015);
  for (let i = 0; i < WHEEL.blades; i += 1)
    parts.add(
      'metal',
      blade.clone(),
      TONE.brass,
      at(AXIS, [0, WHEEL.back + 0.006, 0], -QUARTER, 0).multiply(
        new Matrix4().makeRotationZ((i / WHEEL.blades) * FULL_TURN),
      ),
    );
  blade.dispose();
  parts.on(still);
}

export const wheelTurn = (angle: number): Matrix4 =>
  AXIS.clone().multiply(new Matrix4().makeRotationY(angle)).multiply(AXIS_BACK);

export function addPump(parts: Parts): void {
  addMotor(parts);
  addCase(parts);
}

export function addValve(parts: Parts): void {
  const [x, y, z] = VALVE_AT;
  const r = VALVE_ROOM;
  const place = spot([x, y, z]);
  parts.add('metal', block(0.2, 0.1, 0.2, 0.012), TONE.bronze, at(place, [0, -0.075, 0]));
  parts.add(
    'metal',
    turned(
      [
        [-0.04, r + 0.012],
        [0.002, r + 0.012],
      ],
      40,
    ),
    TONE.bronze,
    place,
  );
  parts.add(
    'paint',
    turned(
      [
        [0.002, r],
        [-0.02, r],
        [-0.02, 0],
      ],
      40,
    ),
    TONE.lead,
    place,
  );
  parts.add(
    'paint',
    turned(
      [
        [0.002, r + 0.012],
        [0.002, r],
      ],
      40,
    ),
    TONE.cut,
    place,
  );
  [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ].forEach(([sx, sz]) => bolt(parts, at(place, [sx * 0.082, -0.025, sz * 0.082]), 0.01));
  const motor = at(place, [0, -0.1, 0.1], QUARTER);
  parts.add(
    'metal',
    turned(
      [
        [0, 0.056],
        [0.02, 0.056],
        [0.02, 0.044],
        [0.1, 0.044],
        [0.11, 0.052],
        [0.18, 0.052],
        [0.19, 0.044],
        [0.19, 0],
      ],
      30,
    ),
    TONE.electric,
    motor,
  );
  parts.add('metal', drum(0.017, 0.03, 16), TONE.steel, at(motor, [0, 0.15, -0.05], -QUARTER));
  parts.add(
    'rubber',
    pipe(
      [
        [x, y - 0.03, z + 0.25],
        [x + 0.02, y + 0.0, z + 0.27],
        [x + 0.06, y - 0.1, z + 0.29],
        [x + 0.09, FLOOR + 0.03, z + 0.22],
      ],
      0.008,
      8,
    ),
    TONE.black,
  );
  nameplate(parts, spot([x + 0.06, y - 0.0245, z + 0.085], -QUARTER), 'J4', 0.05);
}
