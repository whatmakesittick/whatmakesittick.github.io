import { describe, expect, it } from 'vitest';
import type { CameraView } from '../ids';
import { MOMENTS } from '../model/phases';
import { createFireworkStore, viewOf } from '../state';
import { LOOKS_UP } from './burstRoom';
import { SHOTS } from './cameraViews';
import { openFirework } from './openFirework.testkit';

function openingAngle(view: CameraView): number {
  if (view === 'pair') return Math.PI / 2 + LOOKS_UP;
  const [x, y, z] = SHOTS.wide[view].direction;
  return Math.acos(y / Math.hypot(x, y, z));
}

describe('the first picture of an embed that opens on a late chapter', () => {
  it.each(['round', 'star', 'pattern'] as const)('looks up at the burst in %s', async (preset) => {
    const store = createFireworkStore();
    store.getState().applyPreset(preset);
    store.getState().setPhase(MOMENTS.ballOpen);
    const wanted = openingAngle(viewOf(store.getState()));
    const { camera, controls } = (await openFirework(preset, MOMENTS.ballOpen)).rig;
    expect(controls.getPolarAngle()).toBeCloseTo(wanted, 2);
    expect(camera.position.y).toBeLessThan(controls.target.y);
  });
});
