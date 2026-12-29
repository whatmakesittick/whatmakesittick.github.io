import { DirectionalLight, Group, Mesh, Object3D } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CameraRig } from '@core/scene/camera';
import type { ViewportSize } from '@core/scene/lens';
import type { AssemblyState, CameraView } from '../ids';
import { createArtemisStore, createAssemblyState } from '../state';
import type { ArtemisStore, ArtemisStoreState } from '../state';
import { SHOTS, viewPose } from './cameraViews';
import { ArtemisController, GLIDE_S } from './controller';
import type { ArtemisControllerDependencies } from './controller';
import { regionBox } from './pose';
import { SCENE_OPTIONS } from './sceneOptions';
import { DESKTOP, PHONE_EXPANDED, PHONE_PAGE, slopesOf } from './stages.testkit';
import { CURTAIN_S } from './worldSwitch';

const FRAME_S = 0.02;
const CLOSE_M = 1e-3;

const assembly = vi.hoisted(() => ({
  states: [] as AssemblyState[],
  warmUp: vi.fn(),
  dispose: vi.fn(),
}));

vi.mock('./assembly', () => ({
  createAssembly: (_resources: unknown, first: AssemblyState) =>
    (function* () {
      yield;
      assembly.states = [first];
      return {
        root: new Group(),
        sunLight: new DirectionalLight(),
        setState: (state: AssemblyState) => void assembly.states.push(state),
        update: () => false,
        labelAnchors: () => new Map([['orion', new Object3D()]]),
        region: (id: CameraView) => regionBox(id, assembly.states[assembly.states.length - 1].pose),
        warmUp: assembly.warmUp,
        dispose: assembly.dispose,
      };
    })(),
}));

function fakeShell(size: ViewportSize) {
  const resizes = new Set<(size: ViewportSize) => void>();
  const rig = new CameraRig(document.createElement('canvas'), SCENE_OPTIONS.camera);
  rig.setViewport(size);
  const scene = new Group();
  const labels = { attach: vi.fn() };
  const viewport = {
    quality: { software: true },
    renderer: { compileAsync: vi.fn(async () => {}) },
    onResize: (listener: (size: ViewportSize) => void) => {
      listener(size);
      resizes.add(listener);
      return () => resizes.delete(listener);
    },
  };
  const resize = (next: ViewportSize) => {
    rig.setViewport(next);
    resizes.forEach((listener) => listener(next));
  };
  const shell = { scene, labels, rig, viewport } as unknown as ArtemisControllerDependencies;
  return { shell, scene, labels, rig, resizes, resize };
}

describe('the controller', () => {
  let store: ArtemisStore;
  let fake: ReturnType<typeof fakeShell>;
  let artemis: ArtemisController;
  let stage: ViewportSize;

  function push(): void {
    artemis.setState(createAssemblyState(store.getState()), store.getState().playing);
  }

  function act(change: (state: ArtemisStoreState) => void): void {
    change(store.getState());
    push();
  }

  function frames(seconds: number): boolean {
    let moving = false;
    for (let passed = 0; passed < seconds - FRAME_S / 2; passed += FRAME_S) {
      moving = artemis.update(FRAME_S);
      fake.rig.update(FRAME_S);
    }
    return moving;
  }

  function offCourse(): number {
    const { view, pose } = createAssemblyState(store.getState());
    const goal = viewPose(view, pose, regionBox(view, pose), slopesOf(stage));
    const { camera, controls } = fake.rig;
    return camera.position.distanceTo(goal.position) + controls.target.distanceTo(goal.target);
  }

  function grab(): void {
    fake.rig.controls.dispatchEvent({ type: 'start' });
  }

  function curtainShare(): number {
    const curtain = fake.scene.children.find((child) => child instanceof Mesh);
    return curtain?.visible ? (artemis.shown?.closed ?? 0) : 0;
  }

  async function open(size: ViewportSize = DESKTOP): Promise<void> {
    vi.clearAllMocks();
    stage = size;
    store = createArtemisStore();
    fake = fakeShell(size);
    artemis = new ArtemisController(fake.shell);
    await artemis.build(createAssemblyState(store.getState()));
    push();
    artemis.views.frame('pad', false);
  }

  beforeEach(() => open());
  afterEach(() => vi.unstubAllGlobals());

  it('opens straight on the pad', () => {
    expect(offCourse()).toBeLessThan(CLOSE_M);
    expect(fake.labels.attach).toHaveBeenCalledOnce();
    expect(artemis.shown).toMatchObject({ closed: 0, small: false, state: { view: 'pad' } });
  });

  it('glides to the next view, slower while the flight plays', () => {
    frames(FRAME_S);
    act((state) => state.setPhase(20));
    expect(offCourse()).toBeGreaterThan(1);
    frames(GLIDE_S.asked + FRAME_S);
    expect(offCourse()).toBeGreaterThan(1);
    frames(GLIDE_S.playing - GLIDE_S.asked);
    expect(offCourse()).toBeLessThan(CLOSE_M);
    act((state) => state.pause());
    act((state) => state.setPhase(50));
    expect(frames(GLIDE_S.asked / 2)).toBe(true);
    frames(GLIDE_S.asked / 2 + FRAME_S);
    expect(offCourse()).toBeLessThan(CLOSE_M);
    expect(frames(FRAME_S)).toBe(false);
  });

  it('stays on the rocket as it lifts off and leans', () => {
    frames(FRAME_S);
    [12, 13, 14, 15].forEach((unit) => {
      act((state) => state.setPhase(unit));
      frames(FRAME_S);
      expect(offCourse()).toBeLessThan(CLOSE_M);
    });
    act((state) => state.applyPreset('core'));
    frames(2);
    [31, 34, 38, 42].forEach((unit) => {
      act((state) => state.setPhase(unit));
      expect(offCourse()).toBeLessThan(CLOSE_M);
    });
  });

  it('reaches a goal that moves during the glide', () => {
    frames(FRAME_S);
    act((state) => state.applyPreset('boosters'));
    for (let unit = 12; unit <= 14; unit += FRAME_S) {
      act((state) => state.setPhase(unit));
      frames(FRAME_S);
    }
    expect(offCourse()).toBeLessThan(CLOSE_M);
  });

  it('leaves the camera to the reader until the next view, but takes it along', () => {
    frames(FRAME_S);
    act((state) => state.setPhase(12));
    grab();
    const { camera, controls } = fake.rig;
    camera.position.add(new Object3D().position.set(-40, 10, 0));
    const before = camera.position.clone().sub(controls.target);
    const height = controls.target.y;
    act((state) => state.setPhase(14));
    frames(FRAME_S);
    expect(offCourse()).toBeGreaterThan(20);
    expect(camera.position.clone().sub(controls.target).distanceTo(before)).toBeLessThan(CLOSE_M);
    expect(controls.target.y).toBeLessThan(height);
    act((state) => state.setPhase(20));
    frames(GLIDE_S.playing + FRAME_S);
    expect(offCourse()).toBeLessThan(CLOSE_M);
  });

  it('comes back when the reader asks for it, or goes on to another chapter', () => {
    frames(FRAME_S);
    grab();
    fake.rig.camera.position.x += 60;
    artemis.views.frame('pad', true);
    frames(GLIDE_S.playing + FRAME_S);
    expect(offCourse()).toBeLessThan(CLOSE_M);
  });

  it('lets the reader come near and step back within limits', () => {
    const { controls, camera } = fake.rig;
    const framed = camera.position.distanceTo(controls.target);
    expect(controls.minDistance).toBeCloseTo(SHOTS.pad.reach.least * framed);
    expect(controls.maxDistance).toBeCloseTo(SHOTS.pad.reach.most * framed);
    frames(FRAME_S);
    act((state) => state.setSeal('two'));
    expect(controls.maxDistance).toBe(Infinity);
    frames(GLIDE_S.asked + FRAME_S);
    const close = camera.position.distanceTo(controls.target);
    expect(controls.maxDistance).toBeCloseTo(SHOTS.fitting.reach.most * close);
  });

  it('does not let the camera into the ground', () => {
    frames(FRAME_S);
    expect(fake.rig.controls.maxPolarAngle).toBeLessThan(0.7 * Math.PI);
    act((state) => state.setPhase(60));
    frames(GLIDE_S.playing + FRAME_S);
    expect(fake.rig.controls.maxPolarAngle).toBeCloseTo(Math.PI);
  });

  it('goes to the map behind a curtain, and holds the picture until it has closed', () => {
    act((state) => state.applyPreset('moon'));
    frames(2);
    act((state) => state.setFraming('path'));
    expect(assembly.states.at(-1)?.view).toBe('orbit');
    expect(assembly.states.at(-1)?.map).toBeNull();
    expect(frames(CURTAIN_S.close / 2)).toBe(true);
    expect(curtainShare()).toBeGreaterThan(0.3);
    frames(CURTAIN_S.close / 2 + 2 * FRAME_S);
    expect(assembly.states.at(-1)?.view).toBe('path');
    expect(offCourse()).toBeLessThan(CLOSE_M);
    frames(CURTAIN_S.open + FRAME_S);
    expect(curtainShare()).toBe(0);
    expect(frames(FRAME_S)).toBe(false);
  });

  it('shows the newest state when the curtain has closed', () => {
    act((state) => state.applyPreset('moon'));
    frames(2);
    act((state) => state.setPass(3045));
    frames(CURTAIN_S.close / 2);
    act((state) => state.setPass(9545));
    frames(CURTAIN_S.close);
    expect(assembly.states.at(-1)?.map?.pass).toBe(9545);
  });

  it('jumps with less motion', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    await open();
    frames(FRAME_S);
    act((state) => state.setPhase(50));
    expect(offCourse()).toBeLessThan(CLOSE_M);
    act((state) => state.setFraming('path'));
    expect(assembly.states.at(-1)?.view).toBe('path');
    expect(curtainShare()).toBe(0);
    expect(offCourse()).toBeLessThan(CLOSE_M);
  });

  it('frames again when the stage changes its shape', async () => {
    await open(PHONE_PAGE);
    expect(artemis.shown?.small).toBe(true);
    frames(FRAME_S);
    grab();
    stage = PHONE_EXPANDED;
    fake.resize(PHONE_EXPANDED);
    expect(offCourse()).toBeLessThan(CLOSE_M);
  });

  it('cleans up after itself', () => {
    artemis.dispose();
    expect(assembly.dispose).toHaveBeenCalledOnce();
    expect(fake.scene.children).toHaveLength(0);
    expect(fake.resizes.size).toBe(0);
    expect(artemis.shown).toBeNull();
    expect(artemis.update(FRAME_S)).toBe(false);
  });
});
