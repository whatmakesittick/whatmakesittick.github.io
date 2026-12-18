import { describe, expect, it } from 'vitest';
import { CAMERA_VIEW_IDS } from '../ids';
import { CAMERA_VIEWS } from './cameraViews';

const WIDE_FIT_M = 120;

describe('air taxi camera views', () => {
  it('follows an anchor in every view and leaves room for the laptop fit', () => {
    CAMERA_VIEW_IDS.forEach((id) => {
      const view = CAMERA_VIEWS[id];
      expect(view.follow).toBe('position');
      expect(view.distance.min).toBeLessThan(view.distance.max);
    });
    const wide = CAMERA_VIEW_IDS.filter((id) => CAMERA_VIEWS[id].anchor === 'aircraft');
    wide.forEach((id) => expect(CAMERA_VIEWS[id].distance.max).toBeGreaterThanOrEqual(WIDE_FIT_M));
  });

  it('looks from above the horizon in every view', () => {
    CAMERA_VIEW_IDS.forEach((id) => expect(CAMERA_VIEWS[id].direction[1]).toBeGreaterThan(0));
  });
});
