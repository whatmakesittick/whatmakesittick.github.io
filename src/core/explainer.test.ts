import { describe, expect, it } from 'vitest';
import { isLooping, partInfo } from './explainer';

describe('explainer contract', () => {
  it('labels every part and puts the listed ones on the left', () => {
    expect(partInfo(['rotor', 'mast', 'skids'], new Set(['mast'] as const))).toEqual({
      rotor: { labelKey: 'parts.rotor', side: 'right' },
      mast: { labelKey: 'parts.mast', side: 'left' },
      skids: { labelKey: 'parts.skids', side: 'right' },
    });
  });

  it('loops unless the timeline says otherwise', () => {
    expect(isLooping({})).toBe(true);
    expect(isLooping({ loop: false })).toBe(false);
  });
});
