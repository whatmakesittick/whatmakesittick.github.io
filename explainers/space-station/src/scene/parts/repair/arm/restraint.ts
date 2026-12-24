import type { Matrix4 } from 'three';
import { block } from '../../../geometry/repair/softBox';
import {
  circleHole,
  drum,
  outline,
  pipe,
  plate,
  rod,
  spot,
  strap,
  turned,
} from '../../../geometry/repair/solids';
import type { Point2, Point3 } from '../../../geometry/repair/solids';
import { at, bolt, nameplate } from '../hardware';
import type { Parts } from '../looks';
import { TONE } from '../tones';

const PLATE: readonly Point2[] = [
  [-0.25, -0.13],
  [-0.2, -0.17],
  [0.2, -0.17],
  [0.25, -0.13],
  [0.25, 0.13],
  [0.16, 0.18],
  [0.05, 0.18],
  [0.03, 0.11],
  [-0.03, 0.11],
  [-0.05, 0.18],
  [-0.16, 0.18],
  [-0.25, 0.13],
];
const DECK = -0.004;
const FOOT_X = 0.137;
const QUARTER = Math.PI / 2;
const TURN_OUT = 0.12;

function toeLoop(parts: Parts, side: number): void {
  const place = spot([side * FOOT_X, 0, 0.132], 0, side * TURN_OUT);
  const arch: Point3[] = [
    [-0.093, 0, 0],
    [-0.091, 0.05, 0],
    [-0.08, 0.092, 0],
    [-0.047, 0.117, -0.004],
    [0, 0.126, -0.006],
    [0.047, 0.117, -0.004],
    [0.08, 0.092, 0],
    [0.091, 0.05, 0],
    [0.093, 0, 0],
  ];
  parts.add('metal', strap(arch, 0.034, 0.011, [1, 0, 0]), TONE.bronze, place);
  [-1, 1].forEach((x) => {
    parts.add(
      'metal',
      block(0.026, 0.024, 0.05, 0.004),
      TONE.bronze,
      at(place, [x * 0.095, 0.008, 0]),
    );
    parts.add(
      'paint',
      rod([x * 0.098, 0, 0.022], [x * 0.096, 0.062, 0.024], 0.0055),
      '#c9d3a0',
      place,
    );
    bolt(parts, at(place, [x * 0.095, 0.02, 0.016]), 0.005);
  });
  const heel = spot([side * (FOOT_X - 0.012), 0, -0.128], 0, side * TURN_OUT);
  parts.add('metal', block(0.075, 0.05, 0.014, 0.004), TONE.bronze, at(heel, [0, 0.022, 0]));
  parts.add('metal', block(0.075, 0.01, 0.034, 0.003), TONE.bronze, at(heel, [0, 0.046, 0.012]));
}

function paddle(parts: Parts, place: Matrix4, text: 'ROLL' | 'YAW' | 'PITCH'): void {
  const face = outline([
    [-0.05, 0],
    [0.05, 0],
    [0.062, 0.02],
    [0.062, 0.12],
    [0.05, 0.135],
    [-0.05, 0.135],
    [-0.062, 0.12],
    [-0.062, 0.02],
  ]);
  face.holes.push(circleHole(0.034, 0.112, 0.009));
  parts.add('metal', plate(face, 0.01, 0.002), TONE.bronze, place);
  parts.add('metal', block(0.09, 0.02, 0.03, 0.004), TONE.bronze, at(place, [0, -0.004, 0]));
  nameplate(parts, at(place, [0, 0.055, 0.0105]), text, 0.082);
}

function knob(parts: Parts, place: Matrix4, radius: number, length: number): void {
  parts.add(
    'metal',
    turned(
      [
        [0, 0],
        [0, radius * 0.7],
        [0.01, radius],
        [length - 0.01, radius],
        [length, radius * 0.75],
        [length, 0],
      ],
      36,
    ),
    TONE.bronze,
    place,
  );
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2;
    parts.add(
      'metal',
      block(0.006, length * 0.8, 0.01, 0.001),
      TONE.dark,
      at(place, [Math.sin(angle) * radius, length / 2, Math.cos(angle) * radius], 0, angle),
    );
    parts.add(
      'metal',
      block(0.005, 0.004, radius * 0.4, 0.001),
      TONE.dark,
      at(
        place,
        [Math.sin(angle) * radius * 0.55, length + 0.001, Math.cos(angle) * radius * 0.55],
        0,
        angle,
      ),
    );
  }
  parts.add('metal', drum(radius * 0.22, length + 0.012, 16), TONE.steel, place);
}

export function addRestraint(parts: Parts): void {
  const deck = outline(PLATE);
  const dots: readonly Point2[] = [
    [0, -0.05],
    [0.028, -0.05],
    [-0.028, -0.05],
    [0, -0.022],
    [0.028, -0.022],
    [-0.028, -0.022],
    [0.22, -0.08],
    [-0.22, -0.08],
    [0.22, 0.04],
    [-0.22, 0.04],
  ];
  dots.forEach(([x, y]) => deck.holes.push(circleHole(x, y, 0.0095)));
  parts.add('metal', plate(deck, 0.014, 0.002), TONE.bronze, spot([0, DECK, 0], QUARTER));
  [-0.11, 0.05].forEach((z) =>
    parts.add('metal', block(0.42, 0.03, 0.022, 0.003), TONE.bronze, spot([0, -0.032, z])),
  );
  [-1, 1].forEach((side) => toeLoop(parts, side));
  parts.add(
    'metal',
    turned(
      [
        [0, 0.02],
        [0.004, 0.034],
        [0.05, 0.034],
        [0.052, 0.028],
        [0.06, 0.028],
        [0.062, 0.034],
        [0.075, 0.034],
        [0.08, 0.02],
        [0.1, 0.018],
        [0.1, 0],
      ],
      28,
    ),
    TONE.steel,
    spot([0, -0.03, 0.115]),
  );
  parts.add(
    'cloth',
    pipe(
      [
        [0, 0.05, 0.115],
        [0.004, 0.14, 0.12],
        [0.002, 0.24, 0.124],
      ],
      0.022,
      16,
    ),
    TONE.ivory,
  );
  parts.add('metal', rod([0.002, 0.22, 0.123], [0.0, 0.33, 0.13], 0.0085), TONE.steel);
  knob(parts, spot([-0.255, -0.05, -0.02], 0, 0, QUARTER), 0.062, 0.05);
  parts.add('metal', rod([-0.26, -0.05, -0.02], [-0.18, -0.05, -0.02], 0.026, 18), TONE.bronze);
  paddle(parts, spot([0.268, -0.075, -0.03], 0.1, QUARTER, 0), 'ROLL');
  paddle(parts, spot([-0.2, -0.05, -0.19], -0.35, Math.PI, 0), 'YAW');
  parts.add('metal', block(0.13, 0.075, 0.11, 0.008), TONE.dark, spot([0, -0.075, -0.06]));
  parts.add(
    'metal',
    drum(0.058, 0.09, 28),
    TONE.bronze,
    spot([-0.045, -0.13, -0.06], 0, 0, -QUARTER),
  );
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2;
    parts.add(
      'metal',
      drum(0.006, 0.004, 10),
      TONE.steel,
      spot([0.046, -0.13 + Math.sin(angle) * 0.04, -0.06 + Math.cos(angle) * 0.04], 0, 0, -QUARTER),
    );
  }
  knob(parts, spot([-0.05, -0.13, -0.06], 0, 0, QUARTER), 0.048, 0.04);
  parts.add(
    'metal',
    block(0.075, 0.17, 0.075, 0.008),
    TONE.electric,
    spot([0, -0.24, -0.075], 0.1),
  );
  parts.add(
    'metal',
    turned(
      [
        [0, 0.042],
        [0.03, 0.042],
        [0.034, 0.034],
        [0.15, 0.03],
        [0.155, 0.042],
        [0.19, 0.042],
      ],
      12,
    ),
    TONE.bronze,
    spot([0, -0.5, -0.1], 0.08),
  );
  bolt(parts, spot([0, -0.2, -0.03], QUARTER), 0.012);
  bolt(parts, spot([0, -0.28, -0.042], QUARTER), 0.012);
  parts.add('metal', block(0.16, 0.05, 0.12, 0.008), TONE.dark, spot([0, -0.51, -0.105]));
}
