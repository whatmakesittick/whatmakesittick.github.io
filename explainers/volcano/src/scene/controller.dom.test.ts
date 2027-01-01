import { Group, Object3D } from 'three';
import type { Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toRadians } from '@core/math';
import { CameraRig } from '@core/scene/camera';
import type { ViewportSize } from '@core/scene/lens';
import type { AssemblyState, CameraView, PresetId } from '../ids';
import { CAMERA, RIDE_FROM, RIDE_S, RIDE_TOTAL_S } from '../model';
import { createAssemblyState, createVolcanoStore } from '../state';
import type { VolcanoStore, VolcanoStoreState } from '../state';
import { SHOTS, viewPose } from './cameraViews';
import { GLIDE_S, VolcanoController } from './controller';
import type { VolcanoControllerDependencies } from './controller';
import { PipeAnchor, regionBox } from './pose';
import { DESKTOP, PHONE_EXPANDED, PHONE_PAGE, STEADY, slopesOf } from './stages.testkit';

const FRAME_S = 0.02;
const CLOSE = 1e-3;
const GROUND = 1;

const fakes = vi.hoisted(() => ({
  states: [] as AssemblyState[],
  pipeAt: null as unknown as () => Vector3,
  warmUp: vi.fn(),
  layGround: vi.fn(),
  redraw: vi.fn(),
  hang: vi.fn(),
  loadPictures: vi.fn(),
  rush: vi.fn(),
  dispose: vi.fn(),
  loadSummit: vi.fn(),
}));

vi.mock('./geometry/summitGround', () => ({ loadSummit: fakes.loadSummit }));
vi.mock('./geometry/pictures', () => ({ loadPictures: fakes.loadPictures }));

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
        landAt: () => (fakes.states.at(-1)?.look === 'cut' ? -Infinity : GROUND),
        setState: (state: AssemblyState) => {
          fakes.states.push(state);
          if (state.froth) pipe.goTo(state.froth.depthM);
        },
        update: (deltaSeconds: number) => pipe.update(deltaSeconds),
        labelAnchors: () => new Map([['conduit', new Object3D()]]),
        region: (id: CameraView) => regionBox(id, pipe.object.position),
        chaseTarget: () => pipe.object,
        layGround: fakes.layGround,
        redraw: fakes.redraw,
        hang: fakes.hang,
        rush: fakes.rush,
        covers: () => [],
        warmUp: fakes.warmUp,
        dispose: fakes.dispose,
      };
    })(),
}));

function fakeShell(size: ViewportSize) {
  const resizes = new Set<(size: ViewportSize) => void>();
  const canvas = document.createElement('canvas');
  const rig = new CameraRig(canvas, {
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
    renderer: { domElement: canvas },
    compile: vi.fn(async () => {}),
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
  return { shell, scene, labels, rig, resizes, resize, invalidate, canvas };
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

  async function begin(size: ViewportSize, preset?: PresetId): Promise<void> {
    volcano?.dispose();
    vi.clearAllMocks();
    fakes.loadSummit.mockResolvedValue({ name: 'fine' });
    fakes.loadPictures.mockResolvedValue({ day: { close: vi.fn() } });
    stage = size;
    store = createVolcanoStore();
    if (preset) store.getState().applyPreset(preset);
    fake = fakeShell(size);
    volcano = new VolcanoController(fake.shell, STEADY);
    await volcano.build(createAssemblyState(store.getState()));
    push();
  }

  async function arrive(size: ViewportSize = DESKTOP): Promise<void> {
    await begin(size);
    volcano.views.frame('depths', false);
  }

  async function open(size: ViewportSize = DESKTOP): Promise<void> {
    await arrive(size);
    frames(RIDE_TOTAL_S + GLIDE_S.landing + 2 * FRAME_S);
  }

  function heightOverTarget(): number {
    const { camera, controls } = fake.rig;
    return camera.position.y - controls.target.y;
  }

  beforeEach(() => open());
  afterEach(() => {
    volcano.dispose();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('rides up with the magma, looks back down and lands before the open block', async () => {
    await arrive();
    expect(heightOverTarget()).toBeLessThan(0);
    expect(volcano.shown).toBeNull();
    expect(volcano.riding?.depthM).toBeGreaterThan(1000);
    expect(fakes.rush).toHaveBeenLastCalledWith(expect.objectContaining({ torn: 0 }));
    expect(fake.labels.attach).toHaveBeenCalledOnce();
    expect(fakes.states.at(-1)).toMatchObject({ look: 'whole', show: { ground: false } });
    frames(RIDE_S.pipe + RIDE_S.climb);
    expect(heightOverTarget()).toBeGreaterThan(1);
    expect(volcano.riding?.heightM).toBeGreaterThan(250);
    expect(fakes.rush).toHaveBeenLastCalledWith(null);
    frames(RIDE_S.hang + FRAME_S);
    expect(volcano.riding).toBeNull();
    expect(volcano.shown).toBeNull();
    expect(fakes.states.at(-1)).toMatchObject({ look: 'cut', show: { ground: true } });
    frames(GLIDE_S.landing + FRAME_S);
    expect(offCourse()).toBeLessThan(CLOSE);
    expect(volcano.shown).toEqual({ view: 'depths', small: false });
    volcano.views.frame('depths', false);
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it('keeps the ride while the clock runs on and the stage finds its size', async () => {
    await arrive();
    frames(1);
    act((state) => state.setPhase(state.phase + 0.3));
    fake.resize(DESKTOP);
    frames(FRAME_S);
    expect(volcano.riding).not.toBeNull();
  });

  it.each([
    ['a touch', grab],
    ['a drag on the scrubber', () => act((state) => state.setPhase(40))],
    ['a stop of the clock', () => act((state) => state.pause())],
  ])('ends the ride at %s', async (_name, interrupt) => {
    await arrive();
    frames(1);
    interrupt();
    expect(volcano.riding).toBeNull();
    expect(fakes.rush).toHaveBeenLastCalledWith(null);
    frames(GLIDE_S.cutShort + FRAME_S);
    expect(volcano.shown).not.toBeNull();
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it('leaves the ride for the next chapter', async () => {
    await arrive();
    frames(1);
    act((state) => state.applyPreset('gas'));
    expect(volcano.riding).toBeNull();
    frames(GLIDE_S.playing + 0.5);
    expect(volcano.shown?.view).toBe('pipe');
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it.each(['gas', 'height'] as const)('rides again from chapter %s, as often as asked', (id) => {
    frames(FRAME_S);
    act((state) => state.applyPreset(id));
    frames(GLIDE_S.playing + FRAME_S);
    [1, 2].forEach(() => {
      act((state) => state.showWatch('ride'));
      expect(store.getState().phase).toBe(RIDE_FROM);
      expect(volcano.riding?.depthM).toBeGreaterThan(1000);
      frames(2);
      expect(volcano.riding?.depthM).toBeLessThan(900);
    });
    frames(RIDE_TOTAL_S + GLIDE_S.landing);
    expect(volcano.shown?.view).toBe(id === 'gas' ? 'pipe' : 'fountain');
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it('shows a chapter further down at once', async () => {
    await begin(DESKTOP, 'height');
    expect(volcano.riding).toBeNull();
    volcano.views.frame('throat', false);
    expect(offCourse()).toBeLessThan(CLOSE);
    expect(volcano.shown).not.toBeNull();
  });

  it('glides to the next view, slower while the clock runs', () => {
    frames(FRAME_S);
    act((state) => state.setLook('whole'));
    expect(offCourse()).toBeGreaterThan(1);
    frames(GLIDE_S.asked + FRAME_S);
    expect(offCourse()).toBeGreaterThan(CLOSE);
    frames(GLIDE_S.playing - GLIDE_S.asked);
    expect(offCourse()).toBeLessThan(CLOSE);
    act((state) => state.applyPreset('fallout'));
    frames(GLIDE_S.playing + FRAME_S);
    act((state) => state.setWind('southwest'));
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
    act((state) => state.setPhase(40));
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
    expect(controls.maxPolarAngle).toBeLessThan(toRadians(102) + CLOSE);
  });

  it('jumps with less motion', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    await arrive();
    expect(offCourse()).toBeLessThan(CLOSE);
    expect(volcano.shown).not.toBeNull();
    frames(FRAME_S);
    act((state) => state.applyPreset('gas'));
    expect(offCourse()).toBeLessThan(CLOSE);
    act((state) => state.setDepth(10));
    frames(FRAME_S);
    expect(offCourse()).toBeLessThan(CLOSE);
    act((state) => state.showWatch('ride'));
    expect(volcano.riding).toBeNull();
    frames(FRAME_S);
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
    await arrive();
    expect(fakes.loadSummit).not.toHaveBeenCalled();
    frames(FRAME_S);
    await vi.waitFor(() => expect(fakes.layGround).toHaveBeenCalledWith({ name: 'fine' }));
    expect(fakes.warmUp).toHaveBeenCalledOnce();
    expect(fake.invalidate).toHaveBeenCalled();
  });

  it('goes on with the coarse ground when the fine one does not load', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await arrive();
    fakes.loadSummit.mockRejectedValue(new Error('offline'));
    frames(FRAME_S);
    await vi.waitFor(() => expect(warned).toHaveBeenCalledOnce());
    expect(fakes.layGround).not.toHaveBeenCalled();
    warned.mockRestore();
  });

  it('closes the picture of the ground that comes too late', async () => {
    await arrive();
    const close = vi.fn();
    let land = (_ground: unknown): void => {};
    fakes.loadSummit.mockReturnValue(new Promise((resolve) => (land = resolve)));
    frames(FRAME_S);
    await vi.waitFor(() => expect(fakes.loadSummit).toHaveBeenCalled());
    volcano.dispose();
    land({ colours: { close } });
    await vi.waitFor(() => expect(close).toHaveBeenCalledOnce());
    expect(fakes.layGround).not.toHaveBeenCalled();
  });

  it('hangs the pictures as soon as they are read', async () => {
    await begin(DESKTOP);
    await vi.waitFor(() => expect(fakes.hang).toHaveBeenCalledOnce());
    expect(fakes.hang.mock.calls[0][1]).toBe(fake.shell.viewport.renderer);
  });

  it('goes on without the pictures when they do not load', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await begin(DESKTOP);
    fakes.hang.mockClear();
    fakes.loadPictures.mockRejectedValue(new Error('offline'));
    await volcano.build(createAssemblyState(store.getState()));
    await vi.waitFor(() => expect(warned).toHaveBeenCalledOnce());
    expect(fakes.hang).not.toHaveBeenCalled();
    warned.mockRestore();
  });

  it('closes the pictures that come too late', async () => {
    await begin(DESKTOP);
    fakes.hang.mockClear();
    const close = vi.fn();
    let settle = (_pictures: unknown): void => {};
    fakes.loadPictures.mockReturnValue(new Promise((resolve) => (settle = resolve)));
    await volcano.build(createAssemblyState(store.getState()));
    volcano.dispose();
    settle({ day: { close } });
    await vi.waitFor(() => expect(close).toHaveBeenCalledOnce());
    expect(fakes.hang).not.toHaveBeenCalled();
  });

  it('draws the ground again after the browser took the graphics away', () => {
    const { canvas, invalidate } = fake;
    invalidate.mockClear();
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(fakes.redraw).toHaveBeenCalledOnce();
    expect(invalidate).toHaveBeenCalledOnce();
    volcano.dispose();
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(fakes.redraw).toHaveBeenCalledOnce();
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
