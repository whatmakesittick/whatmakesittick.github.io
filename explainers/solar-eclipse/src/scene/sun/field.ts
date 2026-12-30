import { Vector2, Vector3 } from 'three';
import { FULL_TURN, toRadians } from '@core/math';

type Wave = readonly [strength: number, order: number, turnDeg: number];

export const SOURCE_SURFACE = 2.5;

export const FIELDS: readonly (readonly Wave[])[] = [
  [
    [1, 1, 8.5],
    [0.37, 2, 185],
    [0.19, 3, 19],
    [0.13, 4, 147],
    [0.07, 5, 17],
    [0.07, 7, 234],
    [0.02, 10, 156],
    [0.03, 15, 323],
  ],
  [
    [1, 1, 5],
    [0.28, 2, 79],
    [0.27, 3, 38],
    [0.16, 4, 228],
    [0.1, 5, 287],
    [0.04, 7, 140],
    [0.04, 10, 136],
    [0.02, 15, 220],
  ],
];

export const WAVES = FIELDS[0].length;
const SCAN = 1440;

export interface NeutralLine {
  readonly angle: number;
  readonly flux: number;
}

export function fluxOnSource(waves: readonly Wave[], angle: number): number {
  return waves.reduce((sum, [strength, order, turnDeg]) => {
    const fall = SOURCE_SURFACE ** -order;
    const kept = (2 * fall) / (1 + fall * fall);
    return sum + strength * kept * Math.sin(order * angle - toRadians(turnDeg));
  }, 0);
}

function neutralLines(waves: readonly Wave[]): readonly [NeutralLine, NeutralLine] {
  const lines = Array.from({ length: SCAN }, (_, index) => {
    const angle = (index / SCAN) * FULL_TURN;
    return { angle, flux: fluxOnSource(waves, angle) };
  });
  const top = lines.reduce((best, line) => (line.flux > best.flux ? line : best));
  const low = lines.reduce((best, line) => (line.flux < best.flux ? line : best));
  return [top, low];
}

export const NEUTRAL_LINES = FIELDS.map(neutralLines);

export function fieldUniforms() {
  return {
    uWaves: {
      value: FIELDS.flat().map(
        ([strength, order, turn]) => new Vector3(strength, order, toRadians(turn)),
      ),
    },
    uNeutral: { value: NEUTRAL_LINES.flat().map(({ angle, flux }) => new Vector2(angle, flux)) },
  };
}
