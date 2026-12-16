import { describe, expect, it } from 'vitest';
import { SCENE_OPTIONS } from './sceneOptions';

describe('scene options', () => {
  it('opens the zoom from the motors to the whole run', () => {
    expect(SCENE_OPTIONS.camera?.distance).toEqual({ min: 2, max: 400 });
    expect(SCENE_OPTIONS.stage).toBe(false);
    expect(SCENE_OPTIONS.gaugeSide).toBe('right');
  });

  it('keeps the gorge, the pads and the wake undimmed', () => {
    expect(SCENE_OPTIONS.highlight?.undimmed).toEqual([
      'gorge',
      'takeOffPad',
      'landingPlatform',
      'wake',
    ]);
  });

  it('lets the camera dip below the board', () => {
    expect(SCENE_OPTIONS.camera?.maxPolarAngle).toBeGreaterThan(Math.PI / 2);
  });
});
