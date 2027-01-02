import type { Matrix4 } from 'three';
import { HALF_TURN } from '@core/math';
import { block } from '../../geometry/repair/softBox';
import { drum, pipe, spot, turned } from '../../geometry/repair/solids';
import type { Point3, Ring } from '../../geometry/repair/solids';
import { labelGeometry } from './labels';
import type { LabelText } from './labels';
import type { Parts } from './looks';
import { TONE } from './tones';

const RAIL = { width: 0.034, depth: 0.019, lift: 0.062, foot: 0.03, inset: 0.02 } as const;
const BOLT = { washer: 1.45, seat: 0.25, head: 1, height: 0.72, sides: 6 } as const;
const LABEL_LIFT = 0.0012;

export const at = (parent: Matrix4, position: Point3, rx = 0, ry = 0, rz = 0): Matrix4 =>
  parent.clone().multiply(spot(position, rx, ry, rz));

export function bolt(
  parts: Parts,
  place: Matrix4,
  radius: number,
  tint: string = TONE.steel,
): void {
  const { washer, seat, head, height, sides } = BOLT;
  const rings: Ring[] = [
    [0, washer],
    [seat, head],
    [height, head],
    [height, 0],
  ];
  const scaled = rings.map(([y, r]): Ring => [y * radius, r * radius]);
  parts.add('metal', turned(scaled, sides), tint, place);
}

export function boltRow(
  parts: Parts,
  parent: Matrix4,
  from: Point3,
  to: Point3,
  count: number,
  radius: number,
  tint?: string,
): void {
  for (let i = 0; i < count; i += 1) {
    const share = count === 1 ? 0.5 : i / (count - 1);
    const place = from.map((value, axis) => value + (to[axis] - value) * share);
    bolt(parts, at(parent, place as [number, number, number]), radius, tint);
  }
}

export function handrail(
  parts: Parts,
  place: Matrix4,
  length: number,
  tint: string = TONE.gold,
): void {
  const { width, depth, lift, foot, inset } = RAIL;
  parts.add('metal', block(length, depth, width, 0.006), tint, at(place, [0, lift, 0]));
  [-1, 1].forEach((end) => {
    const x = end * (length / 2 - inset);
    parts.add(
      'metal',
      block(0.045, depth * 1.5, width * 1.25, 0.004),
      tint,
      at(place, [x, lift, 0]),
    );
    parts.add('metal', block(0.022, lift, width * 0.8, 0.003), tint, at(place, [x, lift / 2, 0]));
    parts.add('metal', drum(foot, 0.008, 20), tint, at(place, [x, 0, 0]));
    [-1, 1].forEach((side) =>
      bolt(parts, at(place, [x, 0.008, side * foot * 0.68]), 0.0045, TONE.dark),
    );
  });
}

export function nameplate(
  parts: Parts,
  place: Matrix4,
  text: LabelText,
  width: number,
  height = width / 4,
): void {
  parts.add('metal', block(width * 1.06, height * 1.12, 0.002, 0.0008), TONE.plate, place);
  parts.add('label', labelGeometry(text, width, height), '#ffffff', at(place, [0, 0, LABEL_LIFT]));
}

export function fluidPort(parts: Parts, place: Matrix4, bore: number): void {
  const r = bore * 0.5 + 0.014;
  parts.add('metal', drum(r * 1.75, 0.012, 24), TONE.aluminium, place);
  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * HALF_TURN * 2;
    const x = Math.sin(angle) * r * 1.5;
    const z = Math.cos(angle) * r * 1.5;
    bolt(parts, at(place, [x, 0.012, z]), 0.0045);
  }
  const body = turned(
    [
      [0.01, r * 1.1],
      [0.035, r * 1.1],
      [0.04, r * 1.25],
      [0.062, r * 1.25],
      [0.066, r],
      [0.085, r],
      [0.088, r * 0.86],
      [0.112, r * 0.86],
      [0.115, r * 0.6],
      [0.108, 0],
    ],
    28,
  );
  parts.add('metal', body, TONE.steel, place);
  parts.add('metal', drum(r * 1.27, 0.006, 28), TONE.gold, at(place, [0, 0.048, 0]));
}

export function coupling(parts: Parts, place: Matrix4, bore: number): void {
  const r = bore * 0.5 + 0.014;
  const body = turned(
    [
      [0, r * 0.95],
      [0, r * 1.38],
      [0.006, r * 1.45],
      [0.03, r * 1.45],
      [0.034, r * 1.3],
      [0.062, r * 1.3],
      [0.064, r * 1.5],
      [0.082, r * 1.5],
      [0.086, r * 1.18],
      [0.125, r * 1.1],
      [0.128, r * 1.22],
      [0.14, r * 1.22],
      [0.144, r * 0.9],
      [0.165, r * 0.9],
    ],
    28,
  );
  parts.add('metal', body, TONE.steel, place);
  parts.add('metal', drum(r * 1.47, 0.007, 28), TONE.dark, at(place, [0, 0.014, 0]));
  parts.add('metal', drum(r * 1.52, 0.006, 28), TONE.gold, at(place, [0, 0.07, 0]));
  const wide = r * 1.62;
  [-1, 1].forEach((side) =>
    parts.add(
      'metal',
      drum(0.012, 0.01, 16),
      TONE.aluminium,
      at(place, [side * wide, 0.048, 0], 0, 0, (-side * HALF_TURN) / 2),
    ),
  );
  parts.add('metal', block(0.016, 0.03, 0.02, 0.003), TONE.dark, at(place, [0, 0.105, r * 1.25]));
  parts.add(
    'paint',
    drum(0.006, 0.006, 14),
    TONE.stripeRed,
    at(place, [0, 0.105, r * 1.25 + 0.01], HALF_TURN / 2),
  );
}

export const LEVER_PIN = 0.048;

export function couplingLever(parts: Parts, bore: number): void {
  const r = bore * 0.5 + 0.014;
  const wide = r * 1.62;
  const reach = 0.075 + r * 1.4;
  const bail = pipe(
    [
      [-wide, 0, 0],
      [-wide * 1.03, reach * 0.55, 0],
      [-wide * 0.95, reach * 0.92, 0],
      [-wide * 0.6, reach, 0],
      [0, reach * 1.02, 0],
      [wide * 0.6, reach, 0],
      [wide * 0.95, reach * 0.92, 0],
      [wide * 1.03, reach * 0.55, 0],
      [wide, 0, 0],
    ],
    0.0058,
    8,
  );
  parts.add('metal', bail, TONE.steel);
}

export function cablePlug(parts: Parts, place: Matrix4): void {
  const shell = turned(
    [
      [0, 0],
      [0, 0.021],
      [0.004, 0.0235],
      [0.03, 0.0235],
      [0.032, 0.0195],
      [0.05, 0.0195],
      [0.056, 0.015],
      [0.085, 0.0135],
      [0.085, 0],
    ],
    20,
  );
  parts.add('metal', shell, TONE.electric, place);
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * HALF_TURN * 2;
    parts.add(
      'metal',
      block(0.004, 0.024, 0.004, 0.001),
      TONE.dark,
      at(place, [Math.sin(angle) * 0.0235, 0.017, Math.cos(angle) * 0.0235], 0, angle),
    );
  }
}
