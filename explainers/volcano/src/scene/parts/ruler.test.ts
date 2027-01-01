import { describe, expect, it } from 'vitest';
import { COLUMNS, toUnits } from '../../model';
import { marksBelow } from './ruler';

describe('the ruler', () => {
  it('marks every ten kilometres from the ground up to the umbrella', () => {
    expect(marksBelow('helens')).toEqual([0, 100, 200]);
    expect(marksBelow('pinatubo')).toEqual([0, 100, 200, 300]);
  });

  it('ends below the top', () => {
    (['helens', 'pinatubo'] as const).forEach((id) =>
      expect(Math.max(...marksBelow(id))).toBeLessThan(toUnits(COLUMNS[id].topM)),
    );
  });
});
