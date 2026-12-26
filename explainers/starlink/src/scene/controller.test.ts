import { Group, Object3D, PerspectiveCamera, Spherical, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ViewportSize } from '@core/scene/lens';
import type { AssemblyState, CameraView } from '../ids';
import { createAssemblyState, createStarlinkStore } from '../state';
import type { StarlinkStore } from '../state';
import { SHOTS } from './cameraViews';
import { StarlinkController } from './controller';
import type { StarlinkControllerDependencies } from './controller';
import { DESKTOP, LAPTOP, PHONE_EXPANDED, PHONE_PAGE, slopesOf } from './stages.testkit';

const FRAME_S = 0.02;
const FRAMES_TO_SETTLE = 200;
const CLIMB_PER_SECOND = 5;

const assembly = vi.hoisted(() => ({
  drawnKm: 480,
  targetKm: 480,
  still: false,
  warmUp: vi.fn(),
  dispose: vi.fn(),
}));

vi.mock('./assembly', async () => {
  const { regionFromSpec } = await import('@core/scene/regions');
  const { REGION_BOXES, ladderBox } = await import('../model/layout');
  return {
    createAssembly: ({ stillness }: { stillness: boolean }, first: AssemblyState) =>
      (function* () {
        yield;
        assembly.still = stillness;
        assembly.drawnKm = first.heightKm;
        assembly.targetKm = first.heightKm;
        return {
          warmUp: assembly.warmUp,
          dispose: assembly.dispose,
          root: new Group(),
          setState: ({ heightKm }: AssemblyState) => {
            assembly.targetKm = heightKm;
            if (stillness) assembly.drawnKm = heightKm;
          },
          update: (deltaSeconds: number) => {
            const left = assembly.targetKm - assembly.drawnKm;
            assembly.drawnKm =
              Math.abs(left) < 1
                ? assembly.targetKm
                : assembly.drawnKm + left * CLIMB_PER_SECOND * deltaSeconds;
            return left !== 0;
          },
          drawnHeightKm: () => assembly.drawnKm,
          labelAnchors: () => new Map([['boat', new Object3D()]]),
          region: (id: CameraView, shape: 'wide') =>
            regionFromSpec(id === 'ladder' ? ladderBox(assembly.drawnKm) : REGION_BOXES[shape][id]),
        };
      })(),
  };
});

function fakeShell(size: ViewportSize) {
  const listeners = new Map<string, () => void>();
  const resizes = new Set<(size: ViewportSize) => void>();
  let current = size;
  const camera = new PerspectiveCamera();
  const controls = {
    target: new Vector3(),
    maxPolarAngle: Math.PI,
    getPolarAngle: () =>
      new Spherical().setFromVector3(camera.position.clone().sub(controls.target)).phi,
    addEventListener: (name: string, listener: () => void) => listeners.set(name, listener),
    removeEventListener: (name: string) => listeners.delete(name),
  };
  const place = ({ position, target }: { position: Vector3; target: Vector3 }) => {
    camera.position.copy(position);
    controls.target.copy(target);
  };
  const rig = {
    camera,
    controls,
    jumpTo: vi.fn(place),
    tweenTo: vi.fn(place),
    setBounds: vi.fn(),
    framing: () => slopesOf(current),
    follow: vi.fn(),
    setDistanceLimits: vi.fn(),
  };
  const shell = {
    scene: new Group(),
    labels: { attach: vi.fn() },
    rig,
    viewport: {
      quality: { software: true },
      renderer: { compileAsync: vi.fn(async () => {}) },
      onResize: (listener: (size: ViewportSize) => void) => {
        listener(current);
        resizes.add(listener);
        return () => resizes.delete(listener);
      },
    },
  };
  return {
    shell: shell as unknown as StarlinkControllerDependencies,
    scene: shell.scene,
    labels: shell.labels,
    rig,
    resizes,
    listeners,
    resize: (next: ViewportSize) => {
      current = next;
      resizes.forEach((listener) => listener(next));
    },
    grab: () => listeners.get('start')?.(),
  };
}

describe('starlink controller', () => {
  let store: StarlinkStore;
  let fake: ReturnType<typeof fakeShell>;
  let starlink: StarlinkController;

  function push(): void {
    starlink.setState(createAssemblyState(store.getState()));
  }

  function act(change: (state: ReturnType<StarlinkStore['getState']>) => void): void {
    change(store.getState());
    push();
  }

  function settle(): void {
    for (let frame = 0; frame < FRAMES_TO_SETTLE; frame += 1) starlink.update(FRAME_S);
  }

  function eyeDistance(): number {
    return fake.rig.camera.position.distanceTo(fake.rig.controls.target);
  }

  async function open(size = DESKTOP): Promise<void> {
    vi.clearAllMocks();
    store = createStarlinkStore();
    fake = fakeShell(size);
    starlink = new StarlinkController(fake.shell);
    await starlink.build(createAssemblyState(store.getState()));
    push();
    starlink.views.frame('deck', false);
  }

  beforeEach(() => open());
  afterEach(() => vi.unstubAllGlobals());

  it('opens straight on the deck', () => {
    expect(fake.rig.jumpTo).toHaveBeenCalledOnce();
    expect(fake.rig.tweenTo).not.toHaveBeenCalled();
    expect(fake.rig.setDistanceLimits).toHaveBeenLastCalledWith(SHOTS.deck.distance);
    expect(fake.rig.controls.maxPolarAngle).toBe(SHOTS.deck.maxPolarAngle);
    expect(fake.rig.setBounds).toHaveBeenCalledOnce();
    expect(fake.labels.attach).toHaveBeenCalledOnce();
    expect(fake.scene.children).toHaveLength(1);
  });

  it('moves the camera only when the view changes', () => {
    act((state) => state.setAim(20));
    expect(fake.rig.tweenTo).not.toHaveBeenCalled();
    act((state) => state.setPhase(20));
    act((state) => state.setPhase(21));
    expect(fake.rig.tweenTo).toHaveBeenCalledOnce();
    act((state) => state.applyPreset('low'));
    expect(fake.rig.tweenTo).toHaveBeenCalledTimes(2);
  });

  describe('the ladder', () => {
    beforeEach(() => act((state) => state.applyPreset('low')));

    it('backs away with the satellite, frame by frame', () => {
      fake.rig.jumpTo.mockClear();
      const start = eyeDistance();
      act((state) => state.setHeight(35786));
      expect(starlink.update(FRAME_S)).toBe(true);
      expect(eyeDistance()).toBeGreaterThan(start);
      expect(eyeDistance()).toBeLessThan(start * 10);
      settle();
      const frames = fake.rig.jumpTo.mock.calls.length;
      expect(frames).toBeGreaterThan(10);
      expect(starlink.update(FRAME_S)).toBe(false);
      expect(fake.rig.jumpTo).toHaveBeenCalledTimes(frames);
      const settled = fake.rig.camera.position.clone();
      starlink.views.frame('ladder', false);
      expect(settled.distanceTo(fake.rig.camera.position)).toBeLessThan(1e-6);
    });

    it('leaves the camera to the reader until the next height', () => {
      act((state) => state.setHeight(1200));
      starlink.update(FRAME_S);
      fake.grab();
      fake.rig.jumpTo.mockClear();
      settle();
      expect(fake.rig.jumpTo).not.toHaveBeenCalled();
      fake.rig.camera.position.set(-50, 20, 10);
      act((state) => state.setHeight(5000));
      starlink.update(0);
      expect(fake.rig.camera.position.distanceTo(new Vector3(-50, 20, 10))).toBeLessThan(0.5);
      settle();
      const settled = fake.rig.camera.position.clone();
      starlink.views.frame('ladder', false);
      expect(settled.distanceTo(fake.rig.camera.position)).toBeLessThan(1e-6);
    });

    it('eases back from the trip straight to the new height', () => {
      act((state) => state.play());
      settle();
      act((state) => state.setHeight(35786));
      fake.rig.jumpTo.mockClear();
      settle();
      expect(fake.rig.jumpTo).toHaveBeenCalled();
      const settled = fake.rig.camera.position.clone();
      starlink.views.frame('ladder', false);
      expect(settled.distanceTo(fake.rig.camera.position)).toBeLessThan(1e-6);
    });

    it('lets go of the height with the view', () => {
      act((state) => state.setHeight(35786));
      starlink.update(FRAME_S);
      act((state) => state.applyPreset('net'));
      fake.rig.jumpTo.mockClear();
      settle();
      expect(fake.rig.jumpTo).not.toHaveBeenCalled();
    });
  });

  it('fits the picture again when the free area changes, unless the reader moved the camera', () => {
    starlink.update(FRAME_S);
    fake.rig.jumpTo.mockClear();
    fake.resize(LAPTOP);
    expect(fake.rig.tweenTo).toHaveBeenCalledOnce();
    fake.grab();
    fake.resize(DESKTOP);
    expect(fake.rig.tweenTo).toHaveBeenCalledOnce();
    expect(fake.rig.jumpTo).not.toHaveBeenCalled();
    act((state) => state.applyPreset('net'));
    fake.resize(LAPTOP);
    expect(fake.rig.tweenTo).toHaveBeenCalledTimes(3);
  });

  it('cuts to the tall framing when a phone opens the full screen, and back', async () => {
    await open(PHONE_PAGE);
    expect(starlink.small).toBe(true);
    starlink.update(FRAME_S);
    fake.grab();
    fake.rig.jumpTo.mockClear();
    [PHONE_EXPANDED, PHONE_PAGE].forEach((size) => fake.resize(size));
    expect(fake.rig.jumpTo).toHaveBeenCalledTimes(2);
    expect(fake.rig.tweenTo).not.toHaveBeenCalled();
    fake.resize(DESKTOP);
    expect(starlink.small).toBe(false);
  });

  it('cuts instead of flying for a reader who asked for less motion', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    await open();
    act((state) => state.applyPreset('low'));
    act((state) => state.setHeight(35786));
    expect(fake.rig.tweenTo).not.toHaveBeenCalled();
    expect(fake.rig.jumpTo).toHaveBeenCalledTimes(3);
    expect(assembly.still).toBe(true);
    expect(eyeDistance()).toBeGreaterThan(500);
  });

  it('drops a build that was overtaken', async () => {
    const state = createAssemblyState(store.getState());
    await Promise.all([starlink.build(state), starlink.build(state)]);
    expect(fake.scene.children).toHaveLength(1);
  });

  it('leaves nothing behind', async () => {
    starlink.dispose();
    expect(assembly.dispose).toHaveBeenCalled();
    expect(fake.scene.children).toHaveLength(0);
    expect(fake.resizes.size).toBe(0);
    expect(fake.listeners.size).toBe(0);
    expect(starlink.update(FRAME_S)).toBe(false);
  });
});
