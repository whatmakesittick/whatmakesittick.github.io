import { Group, Object3D } from 'three';
import type { Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toRadians } from '@core/math';
import { CameraRig } from '@core/scene/camera';
import type { ViewportSize } from '@core/scene/lens';
import type { AssemblyState, CameraView } from '../ids';
import { CAMERA } from '../model';
import { createAssemblyState, createVolcanoStore } from '../state';
import type { VolcanoStore, VolcanoStoreState } from '../state';
import { SHOTS, viewPose } from './cameraViews';
import { GLIDE_S, VolcanoController } from './controller';
import type { VolcanoControllerDependencies } from './controller';
import { PipeAnchor, regionBox } from './pose';
import { DESKTOP, PHONE_EXPANDED, PHONE_PAGE, slopesOf } from './stages.testkit';

const FRAME_S = 0.02;
const CLOSE = 1e-3;
const GROUND = 2;

const fakes = vi.hoisted(() => ({
  states: [] as AssemblyState[],
  pipeAt: null as unknown as () => Vector3,
  warmUp: vi.fn(),
  layGround: vi.fn(),
  dispose: vi.fn(),
  loadSummit: vi.fn(),
}));

vi.mock('./geometry/summitGround', () => ({ loadSummit: fakes.loadSummit }));

vi.mock('./assembly', () => ({
  createAssembly: ({ stillness }: { stillness: boolean }, first: AssemblyState) =>
    (function* () {
      yield;
      const pipe = new PipeAnchor(first.froth?.depthM ?? 320, stillness);
      fakes.states = [first];
      fakes.pipeAt = () => pipe.object.position;
      return {
        root: new Group(),
        groundAt: () => GROUND,
        setState: (state: AssemblyState) => {
          fakes.states.push(state);
          if (state.froth) pipe.goTo(state.froth.depthM);
        },
        update: (deltaSeconds: number) => pipe.update(deltaSeconds),
        labelAnchors: () => new Map([['conduit', new Object3D()]]),
        region: (id: CameraView) => regionBox(id, pipe.object.position),
        chaseTarget: () => pipe.object,
        layGround: fakes.layGround,
        warmUp: fakes.warmUp,
        dispose: fakes.dispose,
      };
    })(),
}));

function fakeShell(size: ViewportSize) {
  const resizes = new Set<(size: ViewportSize) => void>();
  const rig = new CameraRig(document.createElement('canvas'), {
    fov: CAMERA.fov,
    near: CAMERA.near,
    far: CAMERA.far,
    maxPolarAngle: Math.PI,
    floorMargin: 0,
  });
  rig.setViewport(size);
  const scene = new Group();
  const labels = { attach: vi.fn() };
  const invalidate = vi.fn();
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
  const parts = { scene, labels, rig, viewport, invalidate };
  const shell = parts as unknown as VolcanoControllerDependencies;
  return { shell, scene, labels, rig, resizes, resize, invalidate };
}

describe('the controller', () => {
  let store: VolcanoStore;
  let fake: ReturnType<typeof fakeShell>;
  let volcano: VolcanoController;
  let stage: ViewportSize;

  function push(): void {
    volcano.setState(createAssemblyState(store.getState()), store.getState().playing);
  }

  function act(change: (state: VolcanoStoreState) => void): void {
    change(store.getState());
    push();
  }

  function frames(seconds: number): boolean {
    let moving = false;
    for (let passed = 0; passed < seconds - FRAME_S / 2; passed += FRAME_S) {
      moving = volcano.update(FRAME_S);
      fake.rig.update(FRAME_S);
    }
    return moving;
  }

  function offCourse(): number {
    const state = createAssemblyState(store.getState());
    const goal = viewPose(state, regionBox(state.view, fakes.pipeAt()), slopesOf(stage));
    const { camera, controls } = fake.rig;
    return camera.position.distanceTo(goal.position) + controls.target.distanceTo(goal.target);
  }

  function grab(): void {
    fake.rig.controls.dispatchEvent({ type: 'start' });
  }

  async function open(size: ViewportSize = DESKTOP): Promise<void> {
    vi.clearAllMocks();
    fakes.loadSummit.mockResolvedValue({ name: 'fine' });
    stage = size;
    store = createVolcanoStore();
    fake = fakeShell(size);
    volcano = new VolcanoController(fake.shell);
    await volcano.build(createAssemblyState(store.getState()));
    push();
    volcano.views.frame('depths', false);
  }

  beforeEach(() => open());
  afterEach(() => {
    volcano.dispose();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('opens straight on the block', () => {
    expect(offCourse()).toBeLessThan(CLOSE);
    expect(fake.labels.attach).toHaveBeenCalledOnce();
    expect(volcano.shown).toEqual({ view: 'depths', small: false });
  });

  it('glides to the next view, slower while the clock runs', () => {
    frames(FRAME_S);
    act((state) => state.setLook('whole'));
    expect(offCourse()).toBeGreaterThan(1);
    frames(GLIDE_S.asked + FRAME_S);
    expect(offCourse()).toBeGreaterThan(CLOSE);
    frames(GLIDE_S.playing - GLIDE_S.asked);
    expect(offCourse()).toBeLessThan(CLOSE);
    act((state) => state.pause());
    act((state) => state.setLook('cut'));
    expect(frames(GLIDE_S.asked / 2)).toBe(true);
    frames(GLIDE_S.asked / 2 + FRAME_S);
    expect(offCourse()).toBeLessThan(CLOSE);
    expect(frames(FRAME_S)).toBe(false);
  });

  it('takes its time on the long way out to an ash column and back', () => {
    frames(FRAME_S);
    act((state) => state.applyPreset('others'));
    frames(GLIDE_S.playing + FRAME_S);
    expect(offCourse()).toBeGreaterThan(1);
    frames(GLIDE_S.far - GLIDE_S.playing);
    expect(offCourse()).toBeLessThan(CLOSE);
    act((state) => state.setVolcano('kilauea'));
    frames(GLIDE_S.playing + FRAME_S);
    expect(offCourse()).toBeGreaterThan(CLOSE);
    frames(GLIDE_S.far - GLIDE_S.playing);
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it('rides with the magma without a jump', () => {
    frames(FRAME_S);
    act((state) => state.applyPreset('gas'));
    frames(2);
    act((state) => state.setDepth(0));
    const { target } = fake.rig.controls;
    let [before, fastest] = [target.y, 0];
    for (let frame = 0; frame < 100; frame += 1) {
      frames(FRAME_S);
      expect(offCourse()).toBeLessThan(CLOSE);
      fastest = Math.max(fastest, Math.abs(target.y - before));
      before = target.y;
    }
    expect(target.y).toBeLessThan(-14);
    expect(fastest).toBeLessThan(3);
  });

  it('leaves the camera to the reader until the next view', () => {
    frames(FRAME_S);
    grab();
    fake.rig.camera.position.x -= 12;
    act((state) => state.setPhase(20));
    frames(1);
    expect(offCourse()).toBeGreaterThan(5);
    act((state) => state.setLook('whole'));
    frames(GLIDE_S.playing + FRAME_S);
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it('comes back when the reader asks for it', () => {
    frames(FRAME_S);
    grab();
    fake.rig.camera.position.x -= 12;
    volcano.views.frame('depths', true);
    frames(GLIDE_S.playing + FRAME_S);
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it('keeps the camera before the cut face, at a fair distance and above the ground', () => {
    frames(FRAME_S);
    const { camera, controls } = fake.rig;
    const framed = camera.position.distanceTo(controls.target);
    expect(controls.minDistance).toBeCloseTo(SHOTS.depths.reach.least * framed);
    expect(controls.maxDistance).toBeCloseTo(SHOTS.depths.reach.most * framed);
    expect(controls.maxAzimuthAngle).toBeCloseTo(toRadians(CAMERA.orbitDeg));
    expect(controls.minAzimuthAngle).toBeCloseTo(-toRadians(CAMERA.orbitDeg));
    act((state) => state.setLook('whole'));
    frames(GLIDE_S.playing + 2 * FRAME_S);
    expect(controls.maxAzimuthAngle).toBe(Infinity);
    const distance = camera.position.distanceTo(controls.target);
    const lowest = controls.target.y + distance * Math.cos(controls.maxPolarAngle);
    expect(lowest).toBeGreaterThan(GROUND);
  });

  it('jumps with less motion', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    await open();
    frames(FRAME_S);
    act((state) => state.applyPreset('gas'));
    expect(offCourse()).toBeLessThan(CLOSE);
    act((state) => state.setDepth(10));
    frames(FRAME_S);
    expect(offCourse()).toBeLessThan(CLOSE);
    expect(frames(FRAME_S)).toBe(false);
  });

  it('frames again when the stage changes its shape', async () => {
    await open(PHONE_PAGE);
    expect(volcano.shown?.small).toBe(true);
    frames(FRAME_S);
    grab();
    stage = PHONE_EXPANDED;
    fake.resize(PHONE_EXPANDED);
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it('lays the fine ground once the page has a quiet moment', async () => {
    expect(fakes.loadSummit).not.toHaveBeenCalled();
    frames(FRAME_S);
    await vi.waitFor(() => expect(fakes.layGround).toHaveBeenCalledWith({ name: 'fine' }));
    expect(fakes.warmUp).toHaveBeenCalledOnce();
    expect(fake.invalidate).toHaveBeenCalled();
  });

  it('goes on with the coarse ground when the fine one does not load', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
    fakes.loadSummit.mockRejectedValue(new Error('offline'));
    frames(FRAME_S);
    await vi.waitFor(() => expect(warned).toHaveBeenCalledOnce());
    expect(fakes.layGround).not.toHaveBeenCalled();
    warned.mockRestore();
  });

  it('cleans up after itself', () => {
    volcano.dispose();
    expect(fakes.dispose).toHaveBeenCalledOnce();
    expect(fake.scene.children).toHaveLength(0);
    expect(fake.resizes.size).toBe(0);
    expect(volcano.shown).toBeNull();
    expect(volcano.update(FRAME_S)).toBe(false);
  });
});
