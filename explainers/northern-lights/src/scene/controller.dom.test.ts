import { Group, Mesh } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CameraRig } from '@core/scene/camera';
import type { ViewportSize } from '@core/scene/lens';
import { DESKTOP, PHONE_EXPANDED, PHONE_PAGE } from '@core/scene/stages.testkit';
import { CURTAIN_S } from '@core/scene/worldSwitch';
import { CITY_IDS, SIGHT_IDS } from '../ids';
import type { SightId } from '../ids';
import { createAssemblyState, createAuroraStore } from '../state';
import type { AuroraStore, AuroraStoreState } from '../state';
import { AuroraController, GLIDE_S } from './controller';
import type { AuroraControllerDependencies } from './controller';
import { fakeWorlds } from './fakeWorlds.testkit';
import { REACH, areaOf, poseOf } from './framing';
import { SCENE_OPTIONS } from './sceneOptions';
import { RETRY_MS } from './worldShelf';

const FRAME_S = 0.02;
const CLOSE = 1e-3;

const worlds = vi.hoisted(() => ({ fake: null as ReturnType<typeof fakeWorlds> | null }));

vi.mock('./worlds', () => {
  const forward =
    (name: string) =>
    (...args: unknown[]) =>
      (worlds.fake?.module as unknown as Record<string, (...args: unknown[]) => unknown>)[name](
        ...args,
      );
  return Object.fromEntries(
    ['openGround', 'openOrbit', 'openField', 'loadStars'].map((name) => [name, forward(name)]),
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
  } as unknown as AuroraControllerDependencies;
  return { shell, scene, labels, rig, resizes, resize, compileAsync };
}

const settled = () => new Promise((resolve) => setTimeout(resolve));

describe('the controller', () => {
  let store: AuroraStore;
  let fake: ReturnType<typeof fakeShell>;
  let shelf: ReturnType<typeof fakeWorlds>;
  let aurora: AuroraController;
  let stage: ViewportSize;

  const seen = () => createAssemblyState(store.getState());
  const act = (change: (state: AuroraStoreState) => void) => {
    change(store.getState());
    aurora.setState(seen());
  };
  const go = (sight: SightId) => act((state) => state.setSight(sight));
  const frames = (seconds: number, afterEach = () => {}): boolean => {
    let moving = false;
    for (let passed = 0; passed < seconds - FRAME_S / 2; passed += FRAME_S) {
      moving = aurora.update(FRAME_S);
      fake.rig.update(FRAME_S);
      afterEach();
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
    store = createAuroraStore();
    fake = fakeShell(size);
    aurora = new AuroraController(fake.shell);
    await aurora.build(seen());
    aurora.setState(seen());
    aurora.views.frame('sky', false);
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

  it('opens straight on the ground, and the other worlds after the first picture', async () => {
    await open();
    expect(offCourse()).toBeLessThan(CLOSE);
    expect([...shelf.opened.keys()]).toEqual(['ground']);
    expect(shelf.dressed).not.toHaveBeenCalled();
    frames(FRAME_S);
    await settled();
    expect(shelf.dressed).toHaveBeenCalledOnce();
    expect([...shelf.opened.keys()]).toEqual([...SIGHT_IDS]);
    expect(visible()).toEqual(['ground']);
    expect(fake.compileAsync).toHaveBeenCalled();
    expect(aurora.shown).toMatchObject({ closed: 0, small: false, state: { view: 'sky' } });
  });

  it('stands still while the clock runs', () => {
    [28, 47, 60, 90].forEach((unit) => {
      act((state) => state.setPhase(unit));
      expect(frames(FRAME_S)).toBe(false);
      expect(offCourse()).toBeLessThan(CLOSE);
    });
  });

  it.each(['orbit', 'field'] as const)(
    'goes to %s behind a curtain, on the same clock',
    (sight) => {
      act((state) => state.setPhase(33));
      go(sight);
      expect(visible()).toEqual(['ground']);
      expect(shelf.opened.get('ground')?.states.at(-1)?.sight).toBe('ground');
      frames(CURTAIN_S.close / 2);
      expect(curtainShows()).toBe(true);
      expect(visible()).toEqual(['ground']);
      frames(CURTAIN_S.close / 2 + 2 * FRAME_S);
      expect(visible()).toEqual([sight]);
      expect(offCourse()).toBeLessThan(CLOSE);
      expect(shelf.opened.get(sight)?.states.at(-1)?.unit).toBe(33);
      frames(CURTAIN_S.open + FRAME_S);
      expect(curtainShows()).toBe(false);
      expect(frames(FRAME_S)).toBe(false);
    },
  );

  it('ends on the last choice after many fast ones', () => {
    const choices: SightId[] = ['orbit', 'field', 'ground', 'field', 'orbit', 'ground', 'field'];
    choices.forEach((sight) => {
      go(sight);
      frames(3 * FRAME_S, () => expect(visible()).toHaveLength(1));
    });
    frames(1);
    expect(visible()).toEqual(['field']);
    expect(curtainShows()).toBe(false);
    expect(offCourse()).toBeLessThan(CLOSE);
    go('ground');
    go('field');
    frames(1);
    expect(visible()).toEqual(['field']);
  });

  it('keeps the old picture while a world is still loading', async () => {
    await open();
    let arrive = () => {};
    shelf.gate.hold = new Promise((resolve) => {
      arrive = resolve;
    });
    go('field');
    frames(2, () => {
      expect(aurora.shown?.closed).toBe(0);
      expect(visible()).toEqual(['ground']);
    });
    act((state) => state.setPhase(50));
    arrive();
    await settled();
    frames(1);
    expect(visible()).toEqual(['field']);
    expect(aurora.shown?.closed).toBe(0);
    expect(shelf.opened.get('field')?.states.at(-1)).toMatchObject({ view: seen().view, unit: 50 });
  });

  it('asks again for a world that did not come, at a slow pace', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await open();
    vi.useFakeTimers();
    shelf.gate.failing = true;
    go('field');
    for (let passed = 0; passed < RETRY_MS; passed += RETRY_MS / 50) {
      frames(FRAME_S);
      expect(visible()).toEqual(['ground']);
      expect(aurora.shown?.closed).toBe(0);
      await vi.advanceTimersByTimeAsync(RETRY_MS / 50);
    }
    expect(shelf.module.openField.mock.calls.length).toBeLessThanOrEqual(2);
    shelf.gate.failing = false;
    for (let turn = 0; turn < 3; turn += 1) {
      frames(FRAME_S);
      await vi.advanceTimersByTimeAsync(RETRY_MS);
    }
    frames(1);
    expect(visible()).toEqual(['field']);
    expect(warn).toHaveBeenCalled();
  });

  it('opens the other worlds without the stars, and hangs those up later', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await open();
    vi.useFakeTimers();
    shelf.gate.noStars = true;
    frames(FRAME_S);
    await vi.advanceTimersByTimeAsync(2 * RETRY_MS);
    expect([...shelf.opened.keys()]).toEqual([...SIGHT_IDS]);
    expect(warn).toHaveBeenCalled();
    expect(shelf.dressed).not.toHaveBeenCalled();
    shelf.gate.noStars = false;
    await vi.advanceTimersByTimeAsync(2 * RETRY_MS);
    expect(shelf.dressed).toHaveBeenCalledOnce();
  });

  it('follows the reader away from the arc, and lets the head turn', () => {
    act((state) => state.setPhase(56));
    act((state) => state.setStand(600));
    frames(GLIDE_S.walk + FRAME_S);
    expect(offCourse()).toBeLessThan(CLOSE);
    grab();
    fake.rig.controls.target.x += 0.3 * fake.rig.controls.target.length();
    act((state) => state.setPhase(60));
    frames(1);
    expect(offCourse()).toBeGreaterThan(CLOSE);
    aurora.views.frame('sky', true);
    frames(GLIDE_S.view + FRAME_S);
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it('goes round the Earth from view to view and city to city, never through it', () => {
    const outside = () => expect(fake.rig.camera.position.length()).toBeGreaterThan(1);
    go('orbit');
    frames(1);
    const wander: ((state: AuroraStoreState) => void)[] = [
      (state) => state.setEnergy(4),
      (state) => state.setKp(6),
      ...CITY_IDS.map((city) => (state: AuroraStoreState) => state.setCity(city)),
      (state) => state.setFilter('red'),
      (state) => state.setStorm('may2024'),
      (state) => state.applyPreset('colours'),
      (state) => state.applyPreset('ring'),
    ];
    wander.forEach((step) => {
      act(step);
      frames(GLIDE_S.view + FRAME_S, outside);
      expect(offCourse()).toBeLessThan(CLOSE);
    });
  });

  it('lets the reader come near and step back within limits', () => {
    go('field');
    frames(1);
    const { controls, camera } = fake.rig;
    const framed = camera.position.distanceTo(controls.target);
    const { least, most } = REACH[seen().view];
    expect(controls.minDistance).toBeCloseTo(least * framed);
    expect(controls.maxDistance).toBeCloseTo(most * framed);
  });

  it('jumps with less motion', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    await openAll();
    act((state) => state.setStand(500));
    expect(offCourse()).toBeLessThan(CLOSE);
    go('field');
    frames(2 * FRAME_S);
    expect(visible()).toEqual(['field']);
    expect(curtainShows()).toBe(false);
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it('frames again when the stage changes its shape', async () => {
    await openAll(PHONE_PAGE);
    expect(aurora.shown?.small).toBe(true);
    grab();
    stage = DESKTOP;
    fake.resize(DESKTOP);
    expect(offCourse()).toBeLessThan(CLOSE);
    expect(aurora.shown?.small).toBe(false);
    stage = PHONE_EXPANDED;
    fake.resize(PHONE_EXPANDED);
    expect(offCourse()).toBeLessThan(CLOSE);
  });

  it('cleans up after itself', () => {
    aurora.dispose();
    shelf.opened.forEach(({ dispose }) => expect(dispose).toHaveBeenCalledOnce());
    expect(fake.resizes.size).toBe(0);
    expect(aurora.shown).toBeNull();
    expect(aurora.update(FRAME_S)).toBe(false);
  });
});
