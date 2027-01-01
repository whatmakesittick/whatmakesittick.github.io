import { describe, expect, it } from 'vitest';
import { NIGHT_KMS, noseReOf, secondsAt, tailAt } from '../../../model';
import { LineSheet } from '../lineSheet';
import { FIELD_ROWS, ROWS_A_FOOT } from '../tracing';
import { ON_THE_FIELD, pointAtReach } from './arrows';
import { drawField } from './fieldRows';

const SLOWEST_KMS = 300;
const FASTEST_KMS = 800;
const sheet = new LineSheet(FIELD_ROWS);

function reachesAt(unit: number, kms: number): number[] {
  const noseRe = noseReOf(kms);
  drawField(sheet, { ...tailAt(unit, secondsAt(unit), true), noseRe });
  return ON_THE_FIELD.map(({ foot, half, noses }) => {
    const row = foot * ROWS_A_FOOT + half;
    const point = pointAtReach(sheet, row, noses * noseRe);
    const before = sheet.reachOf(row, Math.floor(point));
    const after = sheet.reachOf(row, Math.floor(point) + 1);
    return (before + (after - before) * (point % 1)) / noseRe;
  });
}

describe('the arrows on the field lines', () => {
  it('stay at one distance from the Earth through the whole night', () => {
    [SLOWEST_KMS, NIGHT_KMS, FASTEST_KMS].forEach((kms) =>
      [0, 8, 16, 21, 22, 30, 40, 50, 70, 100].forEach((unit) =>
        reachesAt(unit, kms).forEach((reach, arrow) =>
          expect(reach).toBeCloseTo(ON_THE_FIELD[arrow].noses, 5),
        ),
      ),
    );
  });

  it('are left out where a line does not reach them', () => {
    expect(pointAtReach(sheet, 0, 1e4)).toBeLessThan(0);
  });
});
