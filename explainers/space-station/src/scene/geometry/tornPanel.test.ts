import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Bin } from './bin';
import { curledSheet, tornPanel } from './tornPanel';

const SIZE = [2.8, 0.035, 3.4] as const;
const LOOK = { color: '#ffffff', roughness: 0.4, metalness: 0 };

describe('torn radiator panel', () => {
  it('shows the bare honeycomb toward the Earth', () => {
    const bare = new Bin();
    tornPanel(new Bin(), bare, LOOK, SIZE);
    const normal = bare.build().getAttribute('normal');
    expect(new Vector3().fromBufferAttribute(normal, 0).y).toBeCloseTo(-1);
  });

  it('curls the loose sheet away from the panel, toward the Earth', () => {
    const sheet = curledSheet(SIZE, false);
    sheet.computeBoundingBox();
    expect(sheet.boundingBox?.min.y).toBeLessThan(-0.5);
    expect(sheet.boundingBox?.max.y).toBeLessThanOrEqual(0);
  });
});
