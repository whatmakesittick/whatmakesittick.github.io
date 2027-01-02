import { Group, Object3D } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CameraRig } from '@core/scene/camera';
import type { ViewportSize } from '@core/scene/lens';
import type { AssemblyState, PresetId } from '../ids';
import { assemblyStateOf } from '../model/assemblyState';
import { RIDE_TOTAL_S } from '../model/ride';
import { DESKTOP, PHONE_PAGE, slopesOf } from '../model/stages.testkit';
import { reachOf, viewPose } from '../model/views';
import { createTornadoStore } from '../state';
import type { TornadoStore, TornadoStoreState } from '../state';
import { TornadoController } from './controller';
import type { TornadoControllerDependencies } from './controller';
import { GLIDE_S } from './framing';
import { SCENE_OPTIONS } from './sceneOptions';

const FRAME_S = 0.02;
const CLOSE = 1e-3;
const LAND_M = 12;
const STEADY = { simplify: () => false, enrich: () => false };

const fakes = vi.hoisted(() => ({
  verdict: 'smooth' as 'waiting' | 'smooth' | 'slow',
  crowded: false,
  reduced: false,
  states: [] as unknown[],
  furnish: vi.fn(),
  update: vi.fn((..._args: unknown[]) => false),
  redraw: vi.fn(),
  dispose: vi.fn(),
  warmUp: vi.fn(),
}));

vi.mock('@core/reducedMotion', () => ({
  prefersReducedMotion: () => fakes.reduced,
  onReducedMotionChange: () => () => {},
}));
vi.mock('./opening', () => ({
  OpeningTrial: class {
    furnished = () => {};
    frame = () => fakes.verdict;
    isCrowded = () => fakes.crowded;
    dispose = () => {};
  },
}));
vi.mock('./gpuFrames', () => ({ GpuFrames: class {} }));
vi.mock('./assembly', () => ({
  loadSurroundings: async () => ({}),
  createAssembly: (_resources: unknown, _land: unknown, first: AssemblyState) =>
    (function* () {
      yield;
      fakes.states = [first];
      return {
        root: new Group(),
        landAt: () => LAND_M,
        setState: (state: AssemblyState) => void fakes.states.push(state),
        update: fakes.update,
        labelAnchors: () => new Map([['funnel', new Object3D()]]),
        cover: () => null,
        prepare: async () => {},
        furnish: fakes.furnish,
        redraw: fakes.redraw,
        warmUp: fakes.warmUp,
        dispose: fakes.dispose,
      };
    })(),
}));

interface Arrival {
  readonly size?: ViewportSize;
  readonly preset?: PresetId;
  readonly software?: boolean;
}

function fakeShell(size: ViewportSize, software: boolean) {
  const resizes = new Set<(size: ViewportSize) => void>();
  const canvas = document.createElement('canvas');
  const element = document.createElement('div');
  const rig = new CameraRig(canvas, SCENE_OPTIONS.camera);
  rig.setViewport(size);
  const invalidate = vi.fn();
  const viewport = {
    element,
    quality: { software },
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
  const scene = new Group();
  const parts = { scene, labels: { attach: vi.fn() }, rig, viewport, invalidate };
  const shell = parts as unknown as TornadoControllerDependencies;
  return { shell, scene, rig, canvas, element, resize, resizes, invalidate };
}

describe('the controller', () => {
  let store: TornadoStore;
  let fake: ReturnType<typeof fakeShell>;
  let tornado: TornadoController;
  let stage: ViewportSize;

  function act(change: (state: TornadoStoreState) => void): void {
    change(store.getState());
  }

  function frames(seconds: number): boolean {
    let moving = false;
    for (let passed = 0; passed < seconds - FRAME_S / 2; passed += FRAME_S) {
      moving = tornado.update(FRAME_S);
      fake.rig.update(FRAME_S);
    }
    return moving;
  }

  function offCourse(): number {
    const state = assemblyStateOf(store.getState(), store.getState().phase);
    const goal = viewPose(state, slopesOf(stage), () => LAND_M);
    const { camera, controls } = fake.rig;
    const { x, y, z } = camera.position;
    const { target } = controls;
    return (
      Math.hypot(x - goal.position[0], y - goal.position[1], z - goal.position[2]) +
      Math.hypot(target.x - goal.target[0], target.y - goal.target[1], target.z - goal.target[2]) +
      Math.abs(camera.zoom - goal.zoom)
    );
  }

  function lastState(): AssemblyState {
    return fakes.states.at(-1) as AssemblyState;
  }

  function grab(): void {
    fake.rig.controls.dispatchEvent({ type: 'start' });
  }

  async function arrive({ size = DESKTOP, preset, software = false }: Arrival = {}) {
    tornado?.dispose();
    vi.clearAllMocks();
    fakes.furnish.mockResolvedValue(undefined);
    stage = size;
    store = createTornadoStore();
    if (preset) store.getState().applyPreset(preset);
    fake = fakeShell(size, software);
    tornado = new TornadoController(fake.shell, STEADY);
    await tornado.build(store.getState());
    tornado.setState(store.getState());
    store.subscribe((state, before) => {
      tornado.setState(state);
      if (state.preset !== before.preset) tornado.views.frame('whole', true);
    });
    tornado.views.frame('whole', false);
  }

  async function settled(arrival: Arrival = {}) {
    fakes.verdict = 'slow';
    await arrive(arrival);
    frames(2 * FRAME_S);
  }

  beforeEach(() => {
    fakes.verdict = 'smooth';
    fakes.crowded = false;
    fakes.reduced = false;
  });
  afterEach(() => tornado.dispose());

  it('hides the stage while it tries how fast it can draw, then rides', async () => {
    fakes.verdict = 'waiting';
    await arrive();
    frames(0.5);
    expect(fake.element.hasAttribute('data-waiting')).toBe(true);
    expect([tornado.riding, tornado.shown]).toEqual([null, null]);
    fakes.verdict = 'smooth';
    frames(2 * FRAME_S);
    expect(fake.element.hasAttribute('data-waiting')).toBe(false);
    expect(tornado.riding?.heightM).toBeLessThan(10);
    expect(tornado.shown).toBeNull();
    frames(RIDE_TOTAL_S);
    expect(tornado.riding).toBeNull();
    expect(tornado.shown?.state.view).toBe('whole');
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it('asks for no new picture while the graphics card is behind', async () => {
    vi.useFakeTimers();
    fakes.verdict = 'waiting';
    await arrive();
    expect(tornado.update(FRAME_S)).toBe(true);
    fakes.crowded = true;
    fakes.update.mockClear();
    expect(tornado.update(FRAME_S)).toBe(false);
    expect(fakes.update).not.toHaveBeenCalled();
    fake.invalidate.mockClear();
    vi.advanceTimersByTime(100);
    expect(fake.invalidate).not.toHaveBeenCalled();
    fakes.crowded = false;
    vi.advanceTimersByTime(100);
    expect(fake.invalidate).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });

  it('tells the storm where the ride is, in every frame', async () => {
    await arrive();
    frames(1);
    const first = lastState().ride ?? 0;
    frames(1);
    expect(lastState().ride).toBeCloseTo(first + 1);
    frames(RIDE_TOTAL_S);
    expect(lastState().ride).toBeNull();
  });

  it.each([
    ['a slow machine', { verdict: 'slow' as const }, {}],
    ['a machine without a graphics card', {}, { software: true }],
    ['a reader who asked for stillness', { reduced: true }, {}],
    ['a chapter further down', {}, { preset: 'house' as const }],
  ])('opens on the picture for %s', async (_who, change, arrival) => {
    Object.assign(fakes, change);
    await arrive(arrival);
    frames(2 * FRAME_S);
    expect(tornado.riding).toBeNull();
    expect(tornado.shown).not.toBeNull();
    expect(fake.element.hasAttribute('data-waiting')).toBe(false);
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it('rides whenever the chip asks for it, also on a slow machine', async () => {
    await settled();
    [1, 2].forEach(() => {
      act((state) => state.showWatch('ride'));
      frames(FRAME_S);
      expect(tornado.riding?.heightM).toBeLessThan(10);
      frames(3);
    });
    frames(RIDE_TOTAL_S);
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it('shows the flight in still pictures to a reader with reduced motion', async () => {
    fakes.reduced = true;
    await arrive();
    act((state) => state.showWatch('ride'));
    const seen = new Set<string>();
    for (let passed = 0; passed < RIDE_TOTAL_S; passed += FRAME_S) {
      frames(FRAME_S);
      seen.add(fake.rig.camera.position.toArray().map(Math.round).join(' '));
    }
    expect(seen.size).toBe(5);
    expect(tornado.riding).toBeNull();
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it('ends the still pictures at a touch', async () => {
    fakes.reduced = true;
    await arrive();
    act((state) => state.showWatch('ride'));
    frames(3);
    grab();
    frames(FRAME_S);
    expect(tornado.riding).toBeNull();
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it('lets the air move until the reader stops it, and while the day is moved by hand', async () => {
    await settled({ preset: 'funnel' });
    const airMoves = () => fakes.update.mock.lastCall?.[2];
    expect(airMoves()).toBe(true);
    act((state) => state.togglePlaying());
    act((state) => state.togglePlaying());
    frames(2 * FRAME_S);
    expect(airMoves()).toBe(false);
    act((state) => state.setPhase(50));
    frames(FRAME_S);
    expect(airMoves()).toBe(true);
    frames(FRAME_S);
    expect(airMoves()).toBe(false);
  });

  it('jumps to the next chapter with reduced motion', async () => {
    fakes.reduced = true;
    await arrive();
    act((state) => state.applyPreset('radar'));
    frames(FRAME_S);
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it.each([
    ['a touch', grab],
    ['a key', () => window.dispatchEvent(new Event('keydown'))],
    ['a drag on the scrubber', () => act((state) => state.setPhase(40))],
    ['a stop of the clock', () => act((state) => state.pause())],
    ['a move of the slider', () => act((state) => state.setShear(12))],
  ])('ends the ride at %s and glides to the picture', async (_name, interrupt) => {
    await arrive();
    frames(3);
    interrupt();
    expect(tornado.riding).toBeNull();
    expect(lastState().ride).toBeNull();
    expect(offCourse()).toBeGreaterThan(CLOSE);
    frames(GLIDE_S.far + FRAME_S);
    expect(tornado.shown).not.toBeNull();
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it('leaves the ride for the next chapter', async () => {
    await arrive();
    frames(3);
    act((state) => state.applyPreset('funnel'));
    expect(tornado.riding).toBeNull();
    frames(GLIDE_S.far + FRAME_S);
    expect(tornado.shown?.state.view).toBe('funnel');
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it('glides to the next view without a jump and without names on the way', async () => {
    await settled({ preset: 'funnel' });
    act((state) => state.applyPreset('house'));
    const { camera } = fake.rig;
    const before = camera.position.clone();
    frames(FRAME_S);
    expect(camera.position.distanceTo(before)).toBeLessThan(200);
    expect(tornado.shown).toBeNull();
    frames(GLIDE_S.near);
    expect(tornado.shown?.state.view).toBe('house');
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it('follows a picture that changes inside its view', async () => {
    await settled({ preset: 'funnel' });
    act((state) => state.setSpread(16));
    expect(offCourse()).toBeGreaterThan(1);
    expect(frames(0.1)).toBe(true);
    frames(4);
    expect(offCourse()).toBeLessThan(CLOSE);
    expect(frames(FRAME_S)).toBe(false);
  });

  it('leaves the camera to the reader until the next view', async () => {
    await settled();
    grab();
    fake.rig.camera.position.x -= 3000;
    act((state) => state.setShear(6));
    frames(2);
    expect(offCourse()).toBeGreaterThan(1000);
    act((state) => state.applyPreset('funnel'));
    frames(GLIDE_S.far + FRAME_S);
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it('keeps a fair distance and never goes under the land', async () => {
    await settled({ preset: 'funnel' });
    const { camera, controls } = fake.rig;
    const framed = camera.position.distanceTo(controls.target);
    expect(controls.minDistance).toBeCloseTo(reachOf('funnel').least * framed);
    expect(controls.maxDistance).toBeCloseTo(reachOf('funnel').most * framed);
    grab();
    camera.position.y = LAND_M - 40;
    controls.dispatchEvent({ type: 'change' });
    expect(camera.position.y).toBeCloseTo(LAND_M + 1);
  });

  it('turns on the spot inside the tornado and goes along with it', async () => {
    await settled({ preset: 'inside' });
    const { camera, controls } = fake.rig;
    expect(controls.enabled).toBe(false);
    fake.canvas.setPointerCapture = vi.fn();
    Object.defineProperty(fake.canvas, 'clientHeight', { value: 400 });
    const pointer = (type: string, clientX: number) =>
      fake.canvas.dispatchEvent(
        new PointerEvent(type, { clientX, clientY: 0, pointerId: 1, button: 0 }),
      );
    const [place, aim] = [camera.position.clone(), controls.target.clone()];
    pointer('pointerdown', 0);
    pointer('pointermove', 60);
    frames(FRAME_S);
    expect(camera.position.distanceTo(place)).toBeLessThan(CLOSE);
    expect(controls.target.distanceTo(aim)).toBeGreaterThan(1);
    act((state) => state.applyPreset('house'));
    frames(GLIDE_S.near + FRAME_S);
    expect(controls.enabled).toBe(true);
  });

  it('fits the picture again when the stage changes', async () => {
    await settled();
    expect(tornado.shown?.small).toBe(false);
    stage = PHONE_PAGE;
    fake.resize(PHONE_PAGE);
    expect(offCourse()).toBeLessThan(CLOSE);
    expect(tornado.shown?.small).toBe(true);
  });

  it('loads the fine pictures after the first frame and goes on without them', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await arrive();
    fakes.furnish.mockRejectedValue(new Error('offline'));
    expect(fakes.furnish).not.toHaveBeenCalled();
    frames(FRAME_S);
    await vi.waitFor(() => expect(warn).toHaveBeenCalled());
    expect(fake.invalidate).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('draws again when the graphics card comes back', async () => {
    await settled();
    fake.canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(fakes.redraw).toHaveBeenCalledOnce();
    expect(fake.invalidate).toHaveBeenCalled();
  });

  it('takes everything down', async () => {
    await settled();
    tornado.dispose();
    expect(fakes.dispose).toHaveBeenCalledOnce();
    expect(fake.scene.children).toHaveLength(0);
    expect(fake.resizes.size).toBe(0);
    expect(tornado.update(FRAME_S)).toBe(false);
  });
});
