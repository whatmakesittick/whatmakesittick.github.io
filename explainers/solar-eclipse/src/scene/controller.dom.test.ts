import { Group, Mesh } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CameraRig } from '@core/scene/camera';
import type { ViewportSize } from '@core/scene/lens';
import type { SightId } from '../ids';
import { createAssemblyState, createEclipseStore } from '../state';
import type { EclipseStore, EclipseStoreState } from '../state';
import { EclipseController, GLIDE_S } from './controller';
import type { EclipseControllerDependencies } from './controller';
import { fakeWorlds } from './fakeWorlds.testkit';
import { REACH, areaOf, poseOf } from './framing';
import { SCENE_OPTIONS } from './sceneOptions';
import { DESKTOP, PHONE_EXPANDED, PHONE_PAGE } from '@core/scene/stages.testkit';
import { RETRY_MS } from './worldShelf';
import { CURTAIN_S } from '@core/scene/worldSwitch';

const FRAME_S = 0.02;
const CLOSE = 1e-3;

const worlds = vi.hoisted(() => ({ fake: null as ReturnType<typeof fakeWorlds> | null }));

vi.mock('./worlds', () => {
  const forward =
    (name: string) =>
    (...args: unknown[]) =>
      (worlds.fake?.module as Record<string, (...args: unknown[]) => unknown>)[name](...args);
  return Object.fromEntries(
    ['openSpace', 'openGround', 'openSun', 'loadSpaceMaps', 'loadRim'].map((name) => [
      name,
      forward(name),
    ]),
  );
});
vi.mock('@core/scene/warmUp', () => ({ whenIdle: (run: () => void) => queueMicrotask(run) }));

function fakeShell(size: ViewportSize) {
  const resizes = new Set<(size: ViewportSize) => void>();
  const rig = new CameraRig(document.createElement('canvas'), SCENE_OPTIONS.camera);
  rig.setViewport(size);
  const scene = new Group();
  const labels = { attach: vi.fn(), anchors: () => new Map() };
  const compileAsync = vi.fn(async () => {});
  const viewport = {
    quality: { software: true },
    renderer: { compileAsync, domElement: document.createElement('canvas') },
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
  const shell = {
    scene,
    labels,
    rig,
    viewport,
    invalidate: vi.fn(),
  } as unknown as EclipseControllerDependencies;
  return { shell, scene, labels, rig, resizes, resize, compileAsync };
}

const settled = () => new Promise((resolve) => setTimeout(resolve));

describe('the controller', () => {
  let store: EclipseStore;
  let fake: ReturnType<typeof fakeShell>;
  let shelf: ReturnType<typeof fakeWorlds>;
  let eclipse: EclipseController;
  let stage: ViewportSize;

  const seen = () => createAssemblyState(store.getState());
  const push = () => eclipse.setState(seen(), store.getState().playing);
  const act = (change: (state: EclipseStoreState) => void) => {
    change(store.getState());
    push();
  };
  const frames = (seconds: number): boolean => {
    let moving = false;
    for (let passed = 0; passed < seconds - FRAME_S / 2; passed += FRAME_S) {
      moving = eclipse.update(FRAME_S);
      fake.rig.update(FRAME_S);
    }
    return moving;
  };
  const offCourse = () => {
    const goal = poseOf(seen(), areaOf(stage));
    const { camera, controls } = fake.rig;
    const apart =
      camera.position.distanceTo(goal.position) + controls.target.distanceTo(goal.target);
    return apart / goal.position.distanceTo(goal.target) + Math.abs(camera.zoom - goal.zoom);
  };
  const grab = () => fake.rig.controls.dispatchEvent({ type: 'start' });
  const visible = () =>
    [...shelf.opened].flatMap(([sight, { root }]) => (root.visible ? [sight] : []));
  const curtainShows = () =>
    fake.scene.children.some((child) => child instanceof Mesh && child.visible);

  async function open(size: ViewportSize = DESKTOP): Promise<void> {
    stage = size;
    shelf = fakeWorlds();
    worlds.fake = shelf;
    store = createEclipseStore();
    fake = fakeShell(size);
    eclipse = new EclipseController(fake.shell);
    await eclipse.build(seen());
    push();
    eclipse.views.frame('shadow', false);
  }

  async function openAll(size?: ViewportSize): Promise<void> {
    await open(size);
    frames(FRAME_S);
    await settled();
  }

  beforeEach(() => openAll());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('opens straight on the shadow, and the other worlds after the first picture', async () => {
    await open();
    expect(offCourse()).toBeLessThan(CLOSE);
    expect([...shelf.opened.keys()]).toEqual(['space']);
    expect(shelf.dressed).not.toHaveBeenCalled();
    frames(FRAME_S);
    await settled();
    expect(shelf.dressed).toHaveBeenCalledOnce();
    expect([...shelf.opened.keys()]).toEqual(['space', 'ground', 'sun']);
    expect(visible()).toEqual(['space']);
    expect(fake.compileAsync).toHaveBeenCalled();
    expect(eclipse.shown).toMatchObject({ closed: 0, small: false, state: { view: 'shadow' } });
  });

  it('stays on the shadow while the clock runs', () => {
    [28, 34, 47, 60].forEach((unit) => {
      act((state) => state.setPhase(unit));
      frames(FRAME_S);
      expect(offCourse()).toBeLessThan(CLOSE);
    });
  });

  it('glides to the next view, slower while the eclipse plays', () => {
    act((state) => state.setView({ track: true }));
    act((state) => state.applyPreset('track'));
    expect(offCourse()).toBeGreaterThan(0.1);
    frames(GLIDE_S.asked + FRAME_S);
    expect(offCourse()).toBeGreaterThan(CLOSE);
    frames(GLIDE_S.playing - GLIDE_S.asked);
    expect(offCourse()).toBeLessThan(CLOSE);
    act((state) => state.setPlace('mecca'));
    expect(frames(GLIDE_S.asked / 2)).toBe(true);
    frames(GLIDE_S.asked / 2 + FRAME_S);
    expect(offCourse()).toBeLessThan(CLOSE);
    expect(frames(FRAME_S)).toBe(false);
  });

  it('goes out to the true distance together with the Moon', () => {
    act((state) => state.setDistance('true'));
    frames(GLIDE_S.far / 2);
    expect(offCourse()).toBeGreaterThan(CLOSE);
    frames(GLIDE_S.far / 2 + FRAME_S);
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it.each(['ground', 'sun'] as const)('goes to the %s behind a curtain', (sight) => {
    act((state) => state.setSight(sight));
    expect(visible()).toEqual(['space']);
    expect(shelf.opened.get('space')?.views.at(-1)).toBe('shadow');
    frames(CURTAIN_S.close / 2);
    expect(curtainShows()).toBe(true);
    expect(visible()).toEqual(['space']);
    frames(CURTAIN_S.close / 2 + 2 * FRAME_S);
    expect(visible()).toEqual([sight]);
    expect(offCourse()).toBeLessThan(CLOSE);
    frames(CURTAIN_S.open + FRAME_S);
    expect(curtainShows()).toBe(false);
    expect(frames(FRAME_S)).toBe(false);
    expect(fake.labels.attach).toHaveBeenCalledTimes(2);
  });

  it('waits behind the curtain for a world that is still loading', async () => {
    await open();
    let arrive = () => {};
    shelf.gate.hold = new Promise((resolve) => {
      arrive = resolve;
    });
    act((state) => state.setSight('sun'));
    frames(2);
    expect(eclipse.shown?.closed).toBe(1);
    expect(visible()).toEqual(['space']);
    act((state) => state.setPhase(50));
    arrive();
    await settled();
    frames(CURTAIN_S.open + 2 * FRAME_S);
    expect(visible()).toEqual(['sun']);
    expect(eclipse.shown?.closed).toBe(0);
    expect(shelf.opened.get('sun')?.views.at(-1)).toBe(seen().view);
  });

  it('dresses the space also when the page did not start there', async () => {
    shelf = fakeWorlds();
    worlds.fake = shelf;
    store.getState().setSight('ground');
    fake = fakeShell(DESKTOP);
    eclipse = new EclipseController(fake.shell);
    await eclipse.build(seen());
    push();
    eclipse.views.frame('horizon', false);
    frames(FRAME_S);
    await settled();
    expect(shelf.dressed).toHaveBeenCalledOnce();
    expect(visible()).toEqual(['ground']);
  });

  it('asks for a lost rim at a slow pace, and goes to the Sun when it is there', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await open();
    vi.useFakeTimers();
    shelf.gate.noRim = true;
    act((state) => state.setSight('sun'));
    for (let passed = 0; passed < RETRY_MS; passed += RETRY_MS / 50) {
      frames(FRAME_S);
      await vi.advanceTimersByTimeAsync(RETRY_MS / 50);
    }
    expect(shelf.module.loadRim.mock.calls.length).toBeLessThanOrEqual(2);
    expect(eclipse.shown?.closed).toBe(1);
    shelf.gate.noRim = false;
    for (let turn = 0; turn < 3; turn += 1) {
      frames(FRAME_S);
      await vi.advanceTimersByTimeAsync(RETRY_MS);
    }
    frames(CURTAIN_S.open + 2 * FRAME_S);
    expect(visible()).toEqual(['sun']);
    expect(warn).toHaveBeenCalled();
  });

  it('opens the other worlds without the pictures, and hangs those up later', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await open();
    vi.useFakeTimers();
    shelf.gate.noPictures = true;
    frames(FRAME_S);
    await vi.advanceTimersByTimeAsync(2 * RETRY_MS);
    expect([...shelf.opened.keys()]).toEqual(['space', 'ground', 'sun']);
    expect(shelf.module.loadSpaceMaps).toHaveBeenCalledTimes(3);
    expect(warn).toHaveBeenCalledTimes(3);
    expect(shelf.dressed).not.toHaveBeenCalled();
    shelf.gate.noPictures = false;
    await vi.advanceTimersByTimeAsync(RETRY_MS);
    expect(shelf.dressed).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(2 * RETRY_MS);
    expect(shelf.module.loadSpaceMaps).toHaveBeenCalledTimes(4);
  });

  it('leaves the camera to the reader until the next view, but takes it along', () => {
    grab();
    const { camera, controls } = fake.rig;
    camera.position.multiplyScalar(1.2);
    const before = camera.position.clone().sub(controls.target);
    act((state) => state.setPhase(60));
    frames(FRAME_S);
    expect(offCourse()).toBeGreaterThan(CLOSE);
    expect(camera.position.clone().sub(controls.target).distanceTo(before)).toBeLessThan(CLOSE);
    act((state) => state.setProbe(500));
    frames(GLIDE_S.playing + FRAME_S);
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it('comes back when the reader asks for it', () => {
    grab();
    fake.rig.camera.position.multiplyScalar(1.3);
    eclipse.views.frame('shadow', true);
    frames(GLIDE_S.playing + FRAME_S);
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it('lets the reader come near and step back within limits', () => {
    const { controls, camera } = fake.rig;
    const framed = camera.position.distanceTo(controls.target);
    expect(controls.minDistance).toBeCloseTo(REACH.shadow.least * framed);
    expect(controls.maxDistance).toBeCloseTo(REACH.shadow.most * framed);
  });

  it('turns the head to the ground on the spot', () => {
    act((state) => state.setSight('ground'));
    frames(1);
    const { camera } = fake.rig;
    const stand = camera.position.clone();
    act((state) => state.setGaze('floor'));
    frames(GLIDE_S.turning / 2);
    expect(camera.position.distanceTo(stand)).toBeLessThan(0.5);
    frames(GLIDE_S.turning / 2 + FRAME_S);
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it('names the light at the rim of the Moon', () => {
    const light = (sight: SightId, unit: number) => {
      act((state) => state.setSight(sight));
      act((state) => state.setPhase(unit));
      frames(1);
      return eclipse.shown?.light;
    };
    expect(light('space', 33)).toBeNull();
    act((state) => state.applyPreset('corona'));
    expect(light('sun', 50)).toBeNull();
    expect(light('sun', 39.5)).not.toBeNull();
    act((state) => state.applyPreset('discs'));
    expect(light('sun', 39.5)).toBeNull();
  });

  it('jumps with less motion', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    await openAll();
    act((state) => state.setDistance('true'));
    expect(offCourse()).toBeLessThan(CLOSE);
    act((state) => state.setSight('sun'));
    frames(2 * FRAME_S);
    expect(visible()).toEqual(['sun']);
    expect(curtainShows()).toBe(false);
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it('frames again when the stage changes its shape', async () => {
    await openAll(PHONE_PAGE);
    expect(eclipse.shown?.small).toBe(true);
    grab();
    stage = DESKTOP;
    fake.resize(DESKTOP);
    expect(offCourse()).toBeLessThan(CLOSE);
    expect(eclipse.shown?.small).toBe(false);
    stage = PHONE_EXPANDED;
    fake.resize(PHONE_EXPANDED);
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it('cleans up after itself', () => {
    eclipse.dispose();
    shelf.opened.forEach(({ dispose }) => expect(dispose).toHaveBeenCalledOnce());
    expect(fake.resizes.size).toBe(0);
    expect(eclipse.shown).toBeNull();
    expect(eclipse.update(FRAME_S)).toBe(false);
  });
});
