import { Object3D, PerspectiveCamera, Scene, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { createSceneTextures } from '@core/scene/textures';
import { CAMERA_FLOOR, OPEN_HALF_MIN_X, SHAFT } from '../model';
import { createAssemblyState, createTunnelStore } from '../state';
import type { PresetId } from '../ids';
import { TunnelController } from './controller';
import type { TunnelControllerDependencies } from './controller';

const ARRIVAL_S = 106;
const OUT_S = 160;
const PUSH_S = 8;
const SHAFT_EYE_MAX_M = 2.5;

function dependencies() {
  const camera = new PerspectiveCamera();
  const controls = { target: new Vector3() };
  const rig = {
    camera,
    controls,
    framing: () => ({ vertical: 0.3, horizontal: 0.26 }),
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
  const renderer = {
    compileAsync: vi.fn(async () => undefined),
  };
  const fake = {
    scene: new Scene(),
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    labels: { attach: vi.fn() },
    rig,
    viewport: { renderer },
    invalidate: vi.fn(),
  };
  return { fake, rig, controller: fake as unknown as TunnelControllerDependencies };
}

function assemblyState(phase: number, preset: PresetId = 'breakthrough') {
  return createAssemblyState(createTunnelStore({ phase, preset }).getState());
}

describe('tunnel boring machine controller', () => {
  it('builds the assembly, frames a machine view in place and removes it again', async () => {
    const { fake, rig, controller } = dependencies();
    const tunnel = new TunnelController(controller);
    tunnel.views.frame('jacksClose', false);
    expect(rig.jumpTo).not.toHaveBeenCalled();
    await tunnel.build(assemblyState(PUSH_S, 'push'));
    tunnel.views.frame('jacksClose', false);
    expect(rig.jumpTo).toHaveBeenCalledTimes(1);
    expect(rig.follow).toHaveBeenLastCalledWith(null, undefined);
    expect(fake.labels.attach).toHaveBeenCalled();
    expect(fake.scene.children).toHaveLength(1);
    tunnel.dispose();
    expect(fake.scene.children).toHaveLength(0);
  });

  it('follows the shaft as it comes, then backs off as the machine comes out', async () => {
    const { rig, controller } = dependencies();
    const tunnel = new TunnelController(controller);
    const arrival = assemblyState(ARRIVAL_S);
    await tunnel.build(arrival);
    tunnel.views.frame('shaftLow', false);
    const [anchor, mode] = rig.follow.mock.lastCall ?? [];
    expect(anchor).toBeInstanceOf(Object3D);
    expect(mode).toBe('position');
    expect(anchor?.position.z).toBeCloseTo(arrival.run.distance, 9);
    const out = assemblyState(OUT_S);
    tunnel.setState(out);
    expect(out.run.distance).toBeLessThan(0);
    expect(anchor?.position.z).toBeCloseTo(out.run.distance / 2, 9);
    tunnel.dispose();
  });

  it('cuts between the shaft and the machine and eases within each', async () => {
    const { rig, controller } = dependencies();
    const tunnel = new TunnelController(controller);
    await tunnel.build(assemblyState(ARRIVAL_S));
    tunnel.views.frame('shaftLow', false);
    tunnel.views.frame('behindHead', true);
    expect(rig.tweenTo).not.toHaveBeenCalled();
    expect(rig.jumpTo).toHaveBeenCalledTimes(2);
    tunnel.views.frame('faceFront', true);
    expect(rig.tweenTo).toHaveBeenCalledTimes(1);
    tunnel.dispose();
  });

  it('puts the low shaft camera in the stretched pit behind the far wall', async () => {
    const { rig, controller } = dependencies();
    const tunnel = new TunnelController(controller);
    const arrival = assemblyState(ARRIVAL_S);
    await tunnel.build(arrival);
    tunnel.views.frame('shaftLow', false);
    tunnel.update(0);
    expect(rig.camera.position.z).toBeGreaterThan(arrival.run.distance + SHAFT.length);
    expect(rig.camera.position.y).toBeLessThan(SHAFT.floorY + SHAFT_EYE_MAX_M);
    tunnel.dispose();
  });

  it('keeps an orbiting machine camera in the open half above the cut floor', async () => {
    const { rig, controller } = dependencies();
    const tunnel = new TunnelController(controller);
    await tunnel.build(assemblyState(PUSH_S, 'push'));
    tunnel.views.frame('jacksClose', false);
    rig.camera.position.set(-6, -12, -20);
    tunnel.update(0);
    expect(rig.camera.position.toArray()).toEqual([OPEN_HALF_MIN_X, CAMERA_FLOOR.machine, -20]);
    tunnel.dispose();
  });
});
