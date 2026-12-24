import { Matrix4 } from 'three';
import { block } from '../../../geometry/repair/softBox';
import { drum, spot, turned } from '../../../geometry/repair/solids';
import type { Point3 } from '../../../geometry/repair/solids';
import { at } from '../hardware';
import type { Parts } from '../looks';
import { TONE } from '../tones';

const QUARTER = Math.PI / 2;

export const DRIVER_GRIP: Point3 = [0, -0.09, -0.03];
const DRIVER_BIT = 0.3;
export const DRIVER_ON_HIP: Matrix4 = spot([-0.262, 0.03, 0.14], 0.2, -0.15, 0.35);

export function addDriver(parts: Parts): void {
  parts.add('metal', block(0.056, 0.085, 0.13, 0.01), TONE.electric);
  parts.add(
    'metal',
    block(0.04, 0.05, 0.004, 0.001),
    TONE.plate,
    spot([0.029, 0.008, 0.01], 0, QUARTER),
  );
  parts.add('metal', block(0.036, 0.12, 0.046, 0.01), TONE.dark, spot([0, -0.09, -0.03], 0.2));
  const nose = spot([0, 0.01, 0.065], QUARTER);
  parts.add(
    'metal',
    turned(
      [
        [0, 0.03],
        [0.03, 0.03],
        [0.034, 0.024],
        [0.075, 0.022],
        [0.076, 0],
      ],
      24,
    ),
    TONE.steel,
    nose,
  );
}

const NOSE = spot([0, 0.01, 0.065], QUARTER);
const BIT_LENGTH = DRIVER_BIT - 0.065;
const NOSE_BACK = NOSE.clone().invert();

export const bitTurn = (spin: number): Matrix4 =>
  NOSE.clone().multiply(new Matrix4().makeRotationY(spin)).multiply(NOSE_BACK);

export function addBit(parts: Parts): void {
  parts.add('metal', drum(0.0095, BIT_LENGTH - 0.07, 6), TONE.steel, at(NOSE, [0, 0.07, 0]));
  parts.add('metal', drum(0.0185, 0.07, 6), TONE.steel, at(NOSE, [0, BIT_LENGTH - 0.07, 0]));
  parts.add('metal', drum(0.021, 0.022, 6), TONE.gold, at(NOSE, [0, 0.105, 0]));
  parts.add(
    'paint',
    block(0.008, 0.05, 0.004, 0.001),
    TONE.black,
    at(NOSE, [0, BIT_LENGTH - 0.036, 0.0165]),
  );
}
