import { Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { CameraRig } from '@core/scene/camera';
import { MaterialLibrary } from '@core/scene/materials';
import { createSceneTextures } from '@core/scene/textures';
import type { PresetId } from '../ids';
import { MOMENTS } from '../model/phases';
import { createAssemblyState, createFireworkStore, viewOf } from '../state';
import { MAX_POLAR_ANGLE, SHOTS } from './cameraViews';
import { FireworkController } from './controller';
import type { FireworkControllerDependencies } from './controller';

const DESKTOP = {
  width: 1440,
  height: 900,
  safe: { top: 0, right: 0, bottom: 0, left: 0 },
};

async function openOn(preset: PresetId): Promise<CameraRig> {
  const store = createFireworkStore();
  store.getState().applyPreset(preset);
  store.getState().setPhase(MOMENTS.ballOpen);
  const rig = new CameraRig(document.createElement('div'), { maxPolarAngle: MAX_POLAR_ANGLE });
  rig.setViewport(DESKTOP);
  const shell = {
    scene: new Scene(),
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    labels: { attach: () => {} },
    rig,
    viewport: {
      quality: { software: true },
      renderer: { compileAsync: async () => {} },
      onResize: () => () => {},
    },
    invalidate: () => {},
  } as unknown as FireworkControllerDependencies;
  const firework = new FireworkController(shell);
  const state = store.getState();
  await firework.build(createAssemblyState(state));
  firework.setState(createAssemblyState(state), viewOf(state));
  firework.views.frame(viewOf(state), false);
  return rig;
}

describe('the first picture of an embed that opens on a late chapter', () => {
  it.each(['round', 'star', 'pattern'] as const)('looks up at the burst in %s', async (preset) => {
    const store = createFireworkStore();
    store.getState().applyPreset(preset);
    store.getState().setPhase(MOMENTS.ballOpen);
    const [x, y, z] = SHOTS.wide[viewOf(store.getState())].direction;
    const { camera, controls } = await openOn(preset);
    const wanted = Math.acos(y / Math.hypot(x, y, z));
    expect(controls.getPolarAngle()).toBeCloseTo(wanted, 2);
    expect(camera.position.y).toBeLessThan(controls.target.y);
  });
});
