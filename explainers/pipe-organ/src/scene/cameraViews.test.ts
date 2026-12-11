import { describe, expect, it } from 'vitest';
import { CAMERA_VIEW_IDS } from '../ids';
import { CAMERA_VIEWS, NOTE_VIEWS } from './cameraViews';

describe('camera views', () => {
  it('frames the region of the same name in every view', () => {
    CAMERA_VIEW_IDS.forEach((id) => expect(CAMERA_VIEWS[id].region).toBe(id));
  });

  it('uses the margins of the spec table and follows nothing', () => {
    expect(CAMERA_VIEW_IDS.map((id) => CAMERA_VIEWS[id].margin)).toEqual([
      1.05, 1.1, 1.15, 1.1, 1.08, 1.1,
    ]);
    CAMERA_VIEW_IDS.forEach((id) => expect(CAMERA_VIEWS[id].follow).toBeUndefined());
  });

  it('reframes the views that sit over the played key', () => {
    expect([...NOTE_VIEWS]).toEqual(['action', 'chest']);
  });
});
