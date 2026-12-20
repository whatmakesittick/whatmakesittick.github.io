import { afterEach, describe, expect, it } from 'vitest';
import { CAMERA_VIEW_IDS, LEFT_LABEL_PARTS, PART_IDS } from '../ids';
import { PART_INFO, VIEW_SIDES, labelSide, useViewSides } from './partInfo';

describe('humanoid robot part labels', () => {
  afterEach(() => useViewSides('walkFollow'));

  it('names every part by its locale key', () => {
    PART_IDS.forEach((id) => expect(PART_INFO[id].labelKey).toBe(`parts.${id}`));
  });

  it('puts the left label parts on the left in the opening view', () => {
    useViewSides('walkFollow');
    PART_IDS.forEach((id) =>
      expect(PART_INFO[id].side).toBe(LEFT_LABEL_PARTS.includes(id) ? 'left' : 'right'),
    );
  });

  it('turns labels to the side each camera view asks for', () => {
    CAMERA_VIEW_IDS.forEach((view) => {
      useViewSides(view);
      Object.entries(VIEW_SIDES[view] ?? {}).forEach(([id, side]) =>
        expect(labelSide(id as (typeof PART_IDS)[number])).toBe(side),
      );
    });
  });

  it('moves the toe label ahead of the foot in the side view', () => {
    useViewSides('walkSide');
    expect(PART_INFO.toe.side).toBe('right');
    expect(PART_INFO.foot.side).toBe('left');
  });
});
