import { describe, expect, it } from 'vitest';
import { runNow } from '@core/scene/pacing';
import { paintRadar } from '../../../model';
import { MOST_COLUMNS, paintRows } from './painter';

describe('the radar picture in rows', () => {
  it.each([
    ['rain', 65, 18],
    ['wind', 20, 42],
    ['wind', 230, 18],
  ] as const)('is the picture of the model: %s at %i km', (signal, distanceKm, minute) => {
    const painted = runNow(paintRows({ signal, distanceKm, minute }));
    const { codes, columns, cellM } = paintRadar(signal, distanceKm, minute);
    expect(painted.columns).toBe(columns);
    expect(painted.columns).toBeLessThanOrEqual(MOST_COLUMNS);
    expect(painted.cellM).toBe(cellM);
    expect(painted.codes).toEqual(codes);
  });
});
