import { Group, Object3D, PerspectiveCamera, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ViewportSize } from '@core/scene/lens';
import { createAssemblyState, createElNinoStore, viewOf } from '../state';
import type { ElNinoStore } from '../state';
import { ElNinoController } from './controller';
import type { ElNinoControllerDependencies } from './controller';
import { DESKTOP, LAPTOP, PHONE_EXPANDED, PHONE_PAGE, slopesOf } from './stages.testkit';

const FRAME_S = 0.02;

const assembly = vi.hoisted(() => ({
  setState: vi.fn(),
  update: vi.fn(() => true),
  warmUp: vi.fn(),
  dispose: vi.fn(),
}));

vi.mock('./assembly', async () => {
  const { regionFromSpec } = await import('@core/scene/regions');
  const { REGION_BOXES } = await import('../model/layout');
  return {
    createAssembly: () =>
      (function* () {
        yield;
        return {
          ...assembly,
          root: new Group(),
          labelAnchors: () => new Map([['indonesia', new Object3D()]]),
          region: (id: 'tank', shape: 'wide') => regionFromSpec(REGION_BOXES[shape][id]),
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
    shell: shell as unknown as ElNinoControllerDependencies,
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

describe('el nino controller', () => {
  let store: ElNinoStore;
  let fake: ReturnType<typeof fakeShell>;
  let elNino: ElNinoController;

  function push(): void {
    const state = store.getState();
    elNino.setState(createAssemblyState(state), viewOf(state));
  }

  async function open(size = DESKTOP): Promise<void> {
    vi.clearAllMocks();
    store = createElNinoStore();
    fake = fakeShell(size);
    elNino = new ElNinoController(fake.shell);
    await elNino.build(createAssemblyState(store.getState()));
    push();
    elNino.views.frame('tank', false);
  }

  beforeEach(() => open());
  afterEach(() => vi.unstubAllGlobals());

  it('opens straight on the whole ocean', () => {
    expect(fake.rig.jumpTo).toHaveBeenCalledOnce();
    expect(fake.rig.tweenTo).not.toHaveBeenCalled();
    expect(fake.rig.setDistanceLimits).toHaveBeenLastCalledWith({ min: 25, max: 170 });
    expect(fake.rig.setBounds).toHaveBeenCalledOnce();
    expect(fake.labels.attach).toHaveBeenCalledOnce();
    expect(fake.scene.children).toHaveLength(1);
  });

  it('moves the camera only when the view changes', () => {
    store.getState().setPhase(9);
    push();
    expect(fake.rig.tweenTo).not.toHaveBeenCalled();
    store.getState().setShape('real');
    push();
    store.getState().setPhase(10);
    push();
    expect(fake.rig.tweenTo).toHaveBeenCalledOnce();
    store.getState().setShape('stretched');
    push();
    expect(fake.rig.tweenTo).toHaveBeenCalledTimes(2);
  });

  it('passes frames on with the distance of the camera', () => {
    expect(elNino.update(FRAME_S)).toBe(true);
    const distance = fake.rig.camera.position.distanceTo(fake.rig.controls.target);
    expect(assembly.update).toHaveBeenLastCalledWith(FRAME_S, distance);
  });

  it('fits the picture again when the free area changes, unless the reader moved the camera', () => {
    elNino.update(FRAME_S);
    fake.rig.jumpTo.mockClear();
    fake.resize(LAPTOP);
    expect(fake.rig.tweenTo).toHaveBeenCalledOnce();
    fake.grab();
    fake.resize(DESKTOP);
    expect(fake.rig.tweenTo).toHaveBeenCalledOnce();
    expect(fake.rig.jumpTo).not.toHaveBeenCalled();
    store.getState().showPlace('indonesia');
    push();
    fake.resize(LAPTOP);
    expect(fake.rig.tweenTo).toHaveBeenCalledTimes(3);
  });

  it('cuts to the tall framing when a phone opens the full screen, and back', async () => {
    await open(PHONE_PAGE);
    expect(elNino.small).toBe(true);
    elNino.update(FRAME_S);
    fake.grab();
    fake.rig.jumpTo.mockClear();
    [PHONE_EXPANDED, PHONE_PAGE].forEach((size) => fake.resize(size));
    expect(fake.rig.jumpTo).toHaveBeenCalledTimes(2);
    expect(fake.rig.tweenTo).not.toHaveBeenCalled();
    fake.resize(DESKTOP);
    expect(elNino.small).toBe(false);
  });

  it('cuts instead of flying for a reader who asked for less motion', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    await open();
    store.getState().showPlace('piura');
    push();
    expect(fake.rig.tweenTo).not.toHaveBeenCalled();
    expect(fake.rig.jumpTo).toHaveBeenCalledTimes(2);
  });

  it('drops a build that was overtaken', async () => {
    const state = createAssemblyState(store.getState());
    await Promise.all([elNino.build(state), elNino.build(state)]);
    expect(fake.scene.children).toHaveLength(1);
  });

  it('leaves nothing behind', async () => {
    elNino.dispose();
    expect(assembly.dispose).toHaveBeenCalled();
    expect(fake.scene.children).toHaveLength(0);
    expect(fake.resizes.size).toBe(0);
    expect(fake.listeners.size).toBe(0);
    expect(elNino.update(FRAME_S)).toBe(false);
  });
});
