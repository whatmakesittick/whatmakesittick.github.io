import { PerspectiveCamera, Scene } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { createSceneTextures } from '@core/scene/textures';
import { assemblyStateOf, createPipeOrganStore } from '../state';
import { PipeOrganController } from './controller';
import type { PipeOrganControllerDependencies } from './controller';

function dependencies() {
  const rig = {
    camera: new PerspectiveCamera(),
    framing: () => ({ vertical: 0.3, horizontal: 0.3 }),
    follow: vi.fn(),
    setBounds: vi.fn(),
    setDistanceLimits: vi.fn(),
    jumpTo: vi.fn(),
    tweenTo: vi.fn(),
  };
  const fake = {
    scene: new Scene(),
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    labels: { attach: vi.fn() },
    rig,
    viewport: { renderer: { compileAsync: vi.fn(async () => undefined) } },
    invalidate: vi.fn(),
  };
  return { fake, rig, controller: fake as unknown as PipeOrganControllerDependencies };
}

describe('pipe organ controller', () => {
  it('frames nothing until the organ is built, then frames its regions', async () => {
    const { fake, rig, controller } = dependencies();
    const organ = new PipeOrganController(controller);
    organ.views.frame('organ', false);
    expect(rig.jumpTo).not.toHaveBeenCalled();
    await organ.build(assemblyStateOf(createPipeOrganStore().getState()));
    organ.views.frame('chest', false);
    expect(rig.jumpTo).toHaveBeenCalledTimes(1);
    expect(fake.labels.attach).toHaveBeenCalled();
    expect(fake.scene.children).toHaveLength(1);
    organ.dispose();
    expect(fake.scene.children).toHaveLength(0);
  });
});
