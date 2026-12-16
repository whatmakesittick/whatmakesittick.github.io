import { Object3D, PerspectiveCamera, Scene, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { createSceneTextures } from '@core/scene/textures';
import { cameraPolarLimit } from '../model';
import { createAssemblyState, createStarshipCatchStore } from '../state';
import { StarshipCatchController } from './controller';
import type { StarshipCatchControllerDependencies } from './controller';

function dependencies() {
  const camera = new PerspectiveCamera();
  const controls = { target: new Vector3(), maxPolarAngle: 0 };
  const rig = {
    camera,
    controls,
    framing: () => ({ vertical: 0.24, horizontal: 0.2 }),
    follow: vi.fn(),
    setBounds: vi.fn(),
    setDistanceLimits: vi.fn(),
    onChange: vi.fn(() => () => {}),
    jumpTo: vi.fn(({ position, target }: { position: Vector3; target: Vector3 }) => {
      camera.position.copy(position);
      controls.target.copy(target);
    }),
    tweenTo: vi.fn(),
  };
  const fake = {
    scene: new Scene(),
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    labels: { attach: vi.fn(), setObstacles: vi.fn() },
    rig,
    viewport: {
      renderer: { compileAsync: vi.fn(async () => undefined) },
      onResize: vi.fn(() => () => undefined),
    },
    invalidate: vi.fn(),
  };
  return { fake, rig, controller: fake as unknown as StarshipCatchControllerDependencies };
}

function assemblyState(phase: number) {
  return createAssemblyState(createStarshipCatchStore({ phase }).getState());
}

describe('starship catch controller', () => {
  it('builds the assembly, frames its views and removes it again', async () => {
    const { fake, rig, controller } = dependencies();
    const starship = new StarshipCatchController(controller);
    starship.views.frame('towerWide', false);
    expect(rig.jumpTo).not.toHaveBeenCalled();
    await starship.build(assemblyState(48));
    starship.views.frame('towerWide', false);
    expect(rig.jumpTo).toHaveBeenCalledTimes(1);
    expect(rig.follow).toHaveBeenLastCalledWith(expect.any(Object3D), 'position');
    expect(fake.labels.attach).toHaveBeenCalled();
    expect(fake.scene.children).toHaveLength(1);
    starship.dispose();
    expect(fake.scene.children).toHaveLength(0);
  });

  it('cuts to a view far from the camera and tweens to a near one', async () => {
    const { rig, controller } = dependencies();
    const starship = new StarshipCatchController(controller);
    await starship.build(assemblyState(58));
    starship.views.frame('towerWide', false);
    starship.setState(assemblyState(30));
    starship.views.frame('burnChase', true);
    expect(rig.tweenTo).not.toHaveBeenCalled();
    expect(rig.jumpTo).toHaveBeenCalledTimes(2);
    starship.views.frame('bayLow', true);
    expect(rig.tweenTo).toHaveBeenCalledTimes(1);
    starship.dispose();
  });

  it('follows the vehicle in a chase view and sets the orbit limit from the camera height', async () => {
    const { rig, controller } = dependencies();
    const starship = new StarshipCatchController(controller);
    await starship.build(assemblyState(50));
    starship.views.frame('bayLow', false);
    const [anchor, mode] = rig.follow.mock.lastCall ?? [];
    expect(mode).toBe('position');
    expect(anchor?.position.y).toBeCloseTo(rig.controls.target.y, 6);
    expect(rig.camera.position.y).toBeGreaterThan(2.99);
    starship.setState(assemblyState(52));
    starship.update(0.016);
    const drop = anchor ? anchor.position.y - rig.controls.target.y : 0;
    const distance = rig.camera.position.distanceTo(rig.controls.target);
    expect(rig.controls.maxPolarAngle).toBeCloseTo(
      cameraPolarLimit(rig.controls.target.y + drop, distance),
      9,
    );
    starship.dispose();
  });
});
