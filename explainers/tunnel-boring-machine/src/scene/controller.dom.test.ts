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
const CLIMB_S = 80;
const OUT_S = 160;
const PUSH_S = 8;
const SHAFT_EYE_MAX_M = 2.5;
const SOFTWARE_STAGE = { width: 412, height: 870 } as const;
const SOFTWARE_PIXELS_MAX = 200_000;
const SWING_MAX = Math.PI / 9;

function dependencies(software = false) {
  const camera = new PerspectiveCamera();
  const controls = {
    target: new Vector3(),
    minAzimuthAngle: -Infinity,
    maxAzimuthAngle: Infinity,
  };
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
    setPixelRatio: vi.fn(),
    setSize: vi.fn(),
  };
  const removeResize = vi.fn();
  const onResize = vi.fn((listener: (size: typeof SOFTWARE_STAGE) => void) => {
    listener(SOFTWARE_STAGE);
    return removeResize;
  });
  const fake = {
    scene: new Scene(),
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    labels: { attach: vi.fn() },
    rig,
    viewport: { renderer, onResize, quality: { software } },
    invalidate: vi.fn(),
  };
  return {
    fake,
    rig,
    renderer,
    onResize,
    removeResize,
    controller: fake as unknown as TunnelControllerDependencies,
  };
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

  it('draws fewer pixels only when WebGL runs in software', () => {
    const hardware = dependencies();
    new TunnelController(hardware.controller).dispose();
    expect(hardware.onResize).not.toHaveBeenCalled();
    const software = dependencies(true);
    const tunnel = new TunnelController(software.controller);
    const [ratio] = software.renderer.setPixelRatio.mock.lastCall ?? [];
    const { width, height } = SOFTWARE_STAGE;
    expect(ratio).toBeLessThan(1);
    expect(width * height * (ratio ?? 1) ** 2).toBeLessThanOrEqual(SOFTWARE_PIXELS_MAX + 1);
    expect(software.renderer.setSize).toHaveBeenLastCalledWith(width, height, false);
    tunnel.dispose();
    expect(software.removeResize).toHaveBeenCalled();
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

  it('holds the low shaft camera to a small sideways swing and frees it for the next view', async () => {
    const { rig, controller } = dependencies();
    const tunnel = new TunnelController(controller);
    await tunnel.build(assemblyState(ARRIVAL_S));
    tunnel.views.frame('shaftLow', false);
    tunnel.update(0);
    expect(rig.controls.maxAzimuthAngle).toBeLessThanOrEqual(SWING_MAX);
    expect(rig.controls.minAzimuthAngle).toBeGreaterThanOrEqual(-SWING_MAX);
    tunnel.views.frame('shaftTop', false);
    expect(rig.controls.minAzimuthAngle).toBe(-Infinity);
    expect(rig.controls.maxAzimuthAngle).toBe(Infinity);
    tunnel.dispose();
  });

  it('shows the machine in section while the shaft is far, then the pit once it is near', async () => {
    const { fake, rig, controller } = dependencies();
    const tunnel = new TunnelController(controller);
    await tunnel.build(assemblyState(ARRIVAL_S));
    tunnel.views.frame('shaftLow', false);
    const pit = rig.camera.position.clone();
    tunnel.setState(assemblyState(CLIMB_S));
    expect(rig.follow).toHaveBeenLastCalledWith(null, undefined);
    expect(fake.scene.getObjectByName('shaftPortal')?.visible).toBe(false);
    const handed = rig.camera.position.clone();
    tunnel.views.frame('sectionSide', false);
    expect(rig.camera.position.distanceTo(handed)).toBeLessThan(1e-6);
    tunnel.views.frame('shaftLow', false);
    tunnel.setState(assemblyState(ARRIVAL_S));
    expect(rig.camera.position.distanceTo(pit)).toBeLessThan(1e-6);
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
