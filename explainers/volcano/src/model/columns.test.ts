import { describe, expect, it } from 'vitest';
import { COLUMNS } from './columns';
import { toUnits } from './scale';
import { CAMERA, REGIONS } from './views';

describe('columns', () => {
  it('stand at their measured heights, inside their region and far plane', () => {
    expect([COLUMNS.helens.topM, COLUMNS.pinatubo.topM]).toEqual([24_000, 35_000]);
    (['helens', 'pinatubo'] as const).forEach((id) => {
      const top = toUnits(COLUMNS[id].topM);
      expect(top).toBeLessThan(REGIONS[id].y[1]);
      expect(top * 4).toBeLessThan(CAMERA.far);
      expect(COLUMNS[id].umbrellaRadius).toBeLessThan(REGIONS[id].z[1]);
    });
  });
});
