import { Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PresetId } from '../ids';
import { PRESETS, createAssemblyState, createFusionStore } from '../state';
import type { FusionStore } from '../state';
import { FusionController } from './controller';
import type { FusionControllerDependencies } from './controller';

const FRAME_S = 0.1;
const OPENED_S = 3.4;

vi.mock('./assembly', async () => {
  const { Group } = await import('three');
  const { regionFromSpec } = await import('@core/scene/regions');
  const { REGION_BOXES } = await import('../model/regions');
  return {
    createAssembly: () =>
      (function* () {
        yield;
        return {
          root: new Group(),
          setState: () => {},
          update: () => false,
          labelAnchors: () => new Map(),
          region: (id: keyof typeof REGION_BOXES) => regionFromSpec(REGION_BOXES[id]),
          dispose: () => {},
        };
      })(),
  };
});

function fakeShell() {
  const camera = {
    position: new Vector3(0, 1, 10),
    zoom: 1,
    updateProjectionMatrix: () => {},
  };
  const controls = {
    target: new Vector3(),
    maxPolarAngle: 0,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  const jumpTo = vi.fn(({ position, target }: { position: Vector3; target: Vector3 }) => {
    camera.position.copy(position);
    controls.target.copy(target);
  });
  const rig = {
    camera,
    controls,
    jumpTo,
    tweenTo: vi.fn(),
    onChange: () => () => {},
    setBounds: vi.fn(),
    framing: () => ({ vertical: 0.33, horizontal: 0.29 }),
    follow: vi.fn(),
    setDistanceLimits: vi.fn(),
  };
  const shell = {
    scene: { add: vi.fn() },
    labels: { attach: vi.fn() },
    rig,
    viewport: { quality: { software: true } },
    invalidate: vi.fn(),
  };
  return { shell: shell as unknown as FusionControllerDependencies, rig, camera, controls };
}

describe('fusion reactor controller', () => {
  afterEach(() => vi.unstubAllGlobals());

  let store: FusionStore;
  let fake: ReturnType<typeof fakeShell>;
  let reactor: FusionController;

  beforeEach(async () => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
    store = createFusionStore();
    fake = fakeShell();
    reactor = new FusionController(fake.shell);
    await reactor.build(createAssemblyState(store.getState()));
    reactor.views.frame('hall', false);
  });

  function show(preset: PresetId): void {
    store.getState().applyPreset(preset);
    reactor.setState(createAssemblyState(store.getState()));
    fake.rig.tweenTo.mockClear();
    reactor.views.frame(PRESETS[preset].camera, true);
  }

  function run(seconds: number): void {
    for (let time = 0; time < seconds - FRAME_S / 2; time += FRAME_S) reactor.update(FRAME_S);
  }

  it('holds the closed view, then moves in with the halves', () => {
    const start = fake.camera.position.clone();
    run(0.7);
    expect(fake.camera.position.distanceTo(start)).toBeCloseTo(0);
    expect(reactor.opening).toBe(true);
    run(OPENED_S - 0.6);
    expect(fake.camera.position.length()).toBeLessThan(start.length());
    expect(reactor.opening).toBe(false);
    expect(reactor.update(FRAME_S)).toBe(false);
  });

  it('starts from the closed view again when the first chapter comes back', () => {
    const start = fake.camera.position.clone();
    run(OPENED_S);
    show('current');
    expect(fake.rig.tweenTo).toHaveBeenCalledOnce();
    show('trap');
    expect(fake.camera.position.distanceTo(start)).toBeCloseTo(0);
    expect(reactor.opening).toBe(true);
  });

  it('jumps to every view for readers who asked for less motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    for (const preset of ['trap', 'closedView', 'partedView', 'current', 'slip'] as const) {
      show(preset);
      const framed = fake.camera.position.clone();
      expect(reactor.opening).toBe(false);
      expect(reactor.update(FRAME_S)).toBe(false);
      expect(fake.camera.position.distanceTo(framed)).toBeCloseTo(0);
      expect(fake.rig.tweenTo).not.toHaveBeenCalled();
    }
  });

  it('cuts through the wall instead of flying through it', () => {
    show('hot');
    expect(fake.rig.tweenTo).not.toHaveBeenCalled();
    expect(fake.camera.position.length()).toBeLessThan(3);
    show('current');
    expect(fake.rig.tweenTo).not.toHaveBeenCalled();
    expect(fake.camera.position.length()).toBeGreaterThan(3);
  });

  it('gives the camera to the reader who grabs it', () => {
    run(1.5);
    const [[, grab]] = fake.controls.addEventListener.mock.calls;
    grab();
    const held = fake.camera.position.clone();
    run(1);
    expect(fake.camera.position.distanceTo(held)).toBeCloseTo(0);
  });
});
