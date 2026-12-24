import { Scene, Vector3 } from 'three';
import type { Object3D } from 'three';
import { CameraRig } from '@core/scene/camera';
import type { ViewportSize } from '@core/scene/lens';
import { MaterialLibrary } from '@core/scene/materials';
import { createSceneTextures } from '@core/scene/textures';
import type { PartId, PresetId } from '../ids';
import { createAssemblyState, createFireworkStore, viewOf } from '../state';
import type { FireworkStore } from '../state';
import { MAX_POLAR_ANGLE } from './cameraViews';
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

export interface OpenFirework {
  store: FireworkStore;
  rig: CameraRig;
  push(): void;
  seenAt(part: PartId): Vector3;
}

export async function openFirework(preset: PresetId, phase: number): Promise<OpenFirework> {
  const store = createFireworkStore();
  store.getState().applyPreset(preset);
  store.getState().setPhase(phase);
  const rig = new CameraRig(document.createElement('div'), { maxPolarAngle: MAX_POLAR_ANGLE });
  rig.setViewport(DESKTOP);
  let anchors: ReadonlyMap<string, Object3D> = new Map();
  const shell = {
    scene: new Scene(),
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    labels: { attach: (attached: ReadonlyMap<string, Object3D>) => (anchors = attached) },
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
  const push = () => {
    const state = store.getState();
    firework.setState(createAssemblyState(state), viewOf(state));
  };
  await firework.build(createAssemblyState(store.getState()));
  push();
  firework.views.frame(viewOf(store.getState()), false);
  rig.camera.updateMatrixWorld();
  return {
    store,
    rig,
    push,
    seenAt(part) {
      const anchor = anchors.get(part);
      if (!anchor) throw new Error(part);
      return anchor.getWorldPosition(new Vector3()).project(rig.camera);
    },
  };
}
