import { MOTORS, SPIN_SIGNS } from './layout';
import type { PlanOffset } from '../ids';

const CONSTRAINTS = 4;

function solve(matrix: number[][], vector: number[]): number[] {
  const size = vector.length;
  const rows = matrix.map((row, index) => [...row, vector[index]]);
  for (let column = 0; column < size; column += 1) {
    const pivot = rows
      .slice(column)
      .reduce(
        (best, row, offset) =>
          Math.abs(row[column]) > Math.abs(rows[best][column]) ? column + offset : best,
        column,
      );
    [rows[column], rows[pivot]] = [rows[pivot], rows[column]];
    for (let row = column + 1; row < size; row += 1) {
      const factor = rows[row][column] / rows[column][column];
      for (let index = column; index <= size; index += 1)
        rows[row][index] -= factor * rows[column][index];
    }
  }
  const result = new Array<number>(size).fill(0);
  for (let row = size - 1; row >= 0; row -= 1) {
    const known = rows[row]
      .slice(row + 1, size)
      .reduce((sum, value, offset) => sum + value * result[row + 1 + offset], 0);
    result[row] = (rows[row][size] - known) / rows[row][row];
  }
  return result;
}

function constraintRows(com: PlanOffset, active: readonly number[]): number[][] {
  return [
    active.map(() => 1),
    active.map((index) => MOTORS[index].x - com[0]),
    active.map((index) => MOTORS[index].z - com[1]),
    active.map((index) => SPIN_SIGNS[index]),
  ];
}

export function allocate(
  totalN: number,
  com: PlanOffset,
  stopped: number | null,
): readonly number[] {
  const active = MOTORS.map((_, index) => index).filter((index) => index !== stopped);
  const rows = constraintRows(com, active);
  const gram = rows.map((left) =>
    rows.map((right) => left.reduce((sum, value, index) => sum + value * right[index], 0)),
  );
  const target = [totalN, 0, 0, 0].slice(0, CONSTRAINTS);
  const weights = solve(gram, target);
  const thrusts = new Array<number>(MOTORS.length).fill(0);
  active.forEach((motor, column) => {
    thrusts[motor] = rows.reduce((sum, row, index) => sum + row[column] * weights[index], 0);
  });
  return thrusts;
}

export function blendThrusts(
  from: readonly number[],
  to: readonly number[],
  share: number,
): readonly number[] {
  return from.map((value, index) => value + (to[index] - value) * share);
}
