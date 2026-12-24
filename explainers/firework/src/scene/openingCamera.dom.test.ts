import { Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { CameraRig } from '@core/scene/camera';
import type { ViewportSize } from '@core/scene/lens';
import { MaterialLibrary } from '@core/scene/materials';
import { createSceneTextures } from '@core/scene/textures';
import type { CameraView, PresetId } from '../ids';
import { MOMENTS } from '../model/phases';
import { createAssemblyState, createFireworkStore, viewOf } from '../state';
import { LOOKS_UP } from './burstRoom';
import { MAX_POLAR_ANGLE, SHOTS } from './cameraViews';
import { FireworkController } from './controller';
import type { FireworkControllerDependencies } from './controller';

const DESKTOP: ViewportSize = {
  width: 1440,
  height: 900,
  safe: { top: 0, right: 0, bottom: 0, left: 0 },
};

const CARD = {
  area: { left: 16, top: 16, right: 216, bottom: 240 },
  onResize: () => () => {},
};

function openingAngle(view: CameraView): number {
  if (view === 'pair') return Math.PI / 2 + LOOKS_UP;
  const [x, y, z] = SHOTS.wide[view].direction;
  return Math.acos(y / Math.hypot(x, y, z));
}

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
      onResize: (listener: (size: ViewportSize) => void) => {
        listener(DESKTOP);
        return () => {};
      },
    },
    invalidate: () => {},
    card: CARD,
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
    const wanted = openingAngle(viewOf(store.getState()));
    const { camera, controls } = await openOn(preset);
    expect(controls.getPolarAngle()).toBeCloseTo(wanted, 2);
    expect(camera.position.y).toBeLessThan(controls.target.y);
  });
});
