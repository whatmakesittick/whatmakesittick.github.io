import { Box3, Object3D, PerspectiveCamera, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ViewportSize } from '@core/scene/lens';
import type { AreaShape, CameraView, PackingId, PresetId } from '../ids';
import { FINALE } from '../model/finale';
import { PRESETS, createAssemblyState, createFireworkStore, viewOf } from '../state';
import type { FireworkStore } from '../state';
import { FireworkController } from './controller';
import type { FireworkControllerDependencies } from './controller';
import { CURTAIN_S } from './viewSwitch';

const FRAME_S = 0.02;
const TALL = { vertical: 0.33, horizontal: 0.25 };
const WIDE = { vertical: 0.3, horizontal: 0.38 };

const assembly = vi.hoisted(() => ({ show: vi.fn(), setFlash: vi.fn(), setState: vi.fn() }));

vi.mock('./assembly', async () => {
  const { Group } = await import('three');
  return {
    createAssembly: () =>
      (function* () {
        yield;
        return {
          ...assembly,
          root: new Group(),
          update: () => false,
          labelAnchors: () => new Map(),
          anchor: () => new Object3D(),
          region: () => new Box3(new Vector3(-80, 100, 0), new Vector3(80, 260, 0)),
          warmUp: () => {},
          dispose: () => {},
        };
      })(),
  };
});

const SIZE: ViewportSize = {
  width: 800,
  height: 900,
  safe: { top: 0, right: 200, bottom: 0, left: 0 },
};

function fakeShell() {
  const listeners = new Map<string, () => void>();
  const resizes: ((size: ViewportSize) => void)[] = [];
  const cardChanges: (() => void)[] = [];
  const camera = new PerspectiveCamera();
  camera.position.set(0, 100, 400);
  const controls = {
    target: new Vector3(0, 100, 0),
    maxPolarAngle: 0,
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
    slopes: TALL,
    jumpTo: vi.fn(place),
    tweenTo: vi.fn(place),
    update: vi.fn(),
    onChange: () => () => {},
    setBounds: vi.fn(),
    framing: () => rig.slopes,
    follow: vi.fn(),
    setDistanceLimits: vi.fn(),
  };
  const shell = {
    scene: { add: vi.fn() },
    labels: { attach: vi.fn() },
    rig,
    viewport: {
      quality: { software: true },
      onResize: (listener: (size: ViewportSize) => void) => {
        listener(SIZE);
        resizes.push(listener);
        return () => {};
      },
    },
    invalidate: vi.fn(),
    card: {
      area: { left: 16, top: 16, right: 190, bottom: 212 },
      onResize: (listener: () => void) => {
        cardChanges.push(listener);
        return () => {};
      },
    },
  };
  const resize = (slopes: typeof TALL) => {
    rig.slopes = slopes;
    resizes.forEach((listener) => listener(SIZE));
  };
  return {
    shell: shell as unknown as FireworkControllerDependencies,
    rig,
    resize,
    resizeCard: () => cardChanges.forEach((listener) => listener()),
    grab: () => listeners.get('start')?.(),
  };
}

describe('firework controller', () => {
  let store: FireworkStore;
  let fake: ReturnType<typeof fakeShell>;
  let firework: FireworkController;

  async function open(preset: PresetId = 'box'): Promise<void> {
    vi.clearAllMocks();
    store = createFireworkStore();
    store.getState().applyPreset(preset);
    fake = fakeShell();
    firework = new FireworkController(fake.shell);
    await firework.build(createAssemblyState(store.getState()));
    push();
    firework.views.frame(PRESETS[preset].camera, false);
  }

  beforeEach(() => open());
  afterEach(() => vi.unstubAllGlobals());

  function push(): void {
    const state = store.getState();
    firework.setState(createAssemblyState(state), viewOf(state));
  }

  function scrub(phase: number): void {
    store.getState().setPhase(phase);
    push();
  }

  function choose(packing: PackingId): void {
    store.setState({ packing });
    push();
  }

  function goTo(preset: PresetId): void {
    store.getState().applyPreset(preset);
    push();
    firework.views.frame(PRESETS[preset].camera, true);
  }

  function run(seconds: number): boolean {
    let moving = false;
    for (let time = 0; time < seconds - FRAME_S / 2; time += FRAME_S) {
      moving = firework.update(FRAME_S);
    }
    return moving;
  }

  function lastShown(): [CameraView, AreaShape] {
    return assembly.show.mock.lastCall as [CameraView, AreaShape];
  }

  it.each(['box', 'fuse', 'star', 'pattern'] as const)(
    'opens straight on the first view of %s, as the embed may',
    async (preset) => {
      await open(preset);
      expect(assembly.show.mock.calls).toEqual([[PRESETS[preset].camera, 'tall']]);
      expect(fake.rig.tweenTo).not.toHaveBeenCalled();
      expect(run(FRAME_S)).toBe(false);
      expect(firework.shown).toMatchObject({ view: PRESETS[preset].camera, closed: 0 });
    },
  );

  it('plays through every cut of a chapter and rests lit on each view', () => {
    const seen: CameraView[] = [];
    [3, 7, 15, 25].forEach((phase) => {
      scrub(phase);
      run(1);
      expect(firework.shown?.closed).toBe(0);
      seen.push(lastShown()[0]);
    });
    expect(seen).toEqual(['bench', 'tube', 'shore', 'sky']);
    expect(fake.rig.tweenTo).toHaveBeenCalledOnce();
  });

  it('keeps asking for frames until a paused scrub is lit again', () => {
    scrub(8);
    expect(firework.update(FRAME_S)).toBe(true);
    expect(firework.shown?.view).toBe('bench');
    expect(run(CURTAIN_S.close)).toBe(true);
    expect(firework.shown?.view).toBe('tube');
    expect(run(CURTAIN_S.open + FRAME_S)).toBe(false);
    expect(firework.shown?.closed).toBe(0);
  });

  it('keeps the old moment in the old view until the curtain is shut', () => {
    assembly.setState.mockClear();
    scrub(15);
    firework.update(FRAME_S);
    expect(assembly.setState).not.toHaveBeenCalled();
    expect(lastShown()[0]).toBe('bench');
    run(1);
    expect(assembly.setState.mock.lastCall?.[0]).toMatchObject({ phase: 15 });
    expect(lastShown()[0]).toBe('shore');
  });

  it('takes a new chapter in the middle of a change', () => {
    scrub(8);
    run(CURTAIN_S.close / 2);
    goTo('pattern');
    run(1);
    expect(assembly.show.mock.calls.map(([view]) => view)).toEqual(['bench', 'ride']);
    expect(firework.shown).toMatchObject({ view: 'ride', closed: 0 });
  });

  it('cuts from the breaking shell of the last chapter to its burst in the sky', () => {
    goTo('pattern');
    run(1);
    [19.3, 20, 25].forEach((phase) => {
      scrub(phase);
      run(1);
    });
    expect(assembly.show.mock.calls.map(([view]) => view)).toEqual(['bench', 'ride', 'pair']);
  });

  it('turns back to the open view when the scrubber returns in time', () => {
    scrub(8);
    run(CURTAIN_S.close / 2);
    scrub(3);
    run(1);
    expect(assembly.show).toHaveBeenCalledOnce();
    expect(firework.shown).toMatchObject({ view: 'bench', closed: 0 });
  });

  it('frames the shown view again for a chapter or a reset that stays there', () => {
    scrub(25);
    run(1);
    fake.rig.tweenTo.mockClear();
    fake.grab();
    firework.views.frame('bench', true);
    expect(lastShown()[0]).toBe('sky');
    expect(fake.rig.tweenTo).toHaveBeenCalledOnce();
  });

  it('fits the picture again when the free area changes, unless the reader moved the camera', () => {
    run(FRAME_S);
    fake.rig.jumpTo.mockClear();
    fake.resize({ ...TALL, vertical: 0.28 });
    expect(fake.rig.tweenTo).toHaveBeenCalledOnce();
    fake.grab();
    fake.resize(TALL);
    expect(fake.rig.tweenTo).toHaveBeenCalledOnce();
    fake.resize(WIDE);
    expect(lastShown()).toEqual(['bench', 'wide']);
    expect(fake.rig.jumpTo).toHaveBeenCalledOnce();
  });

  describe('beside the card of the last chapter', () => {
    beforeEach(() => {
      goTo('pattern');
      scrub(25);
      run(1);
      fake.rig.tweenTo.mockClear();
      fake.rig.jumpTo.mockClear();
    });

    it('comes closer or backs off when another pattern reaches less or farther', () => {
      choose('smiley');
      run(FRAME_S);
      expect(fake.rig.tweenTo).not.toHaveBeenCalled();
      const near = fake.rig.camera.position.distanceTo(fake.rig.controls.target);
      choose('ball');
      run(1);
      expect(fake.rig.tweenTo).toHaveBeenCalledOnce();
      expect(fake.rig.camera.position.distanceTo(fake.rig.controls.target)).toBeGreaterThan(near);
      choose('ring');
      run(1);
      expect(fake.rig.tweenTo).toHaveBeenCalledTimes(2);
      expect(fake.rig.camera.position.distanceTo(fake.rig.controls.target)).toBeCloseTo(near);
    });

    it('leaves the camera to a reader who moved it', () => {
      fake.grab();
      choose('ball');
      run(1);
      fake.resizeCard();
      expect(fake.rig.tweenTo).not.toHaveBeenCalled();
      expect(fake.rig.jumpTo).not.toHaveBeenCalled();
    });

    it('stays put for a pattern whose burst comes after a cut', () => {
      store.setState({ packing: 'ball', phase: 18 });
      push();
      run(CURTAIN_S.close / 2);
      expect(fake.rig.tweenTo).not.toHaveBeenCalled();
      run(1);
      expect(lastShown()[0]).toBe('ride');
    });

    it('makes room again when the card changes its size, in this view only', () => {
      fake.resizeCard();
      expect(fake.rig.tweenTo).toHaveBeenCalledOnce();
      scrub(18);
      run(1);
      fake.rig.tweenTo.mockClear();
      fake.resizeCard();
      expect(fake.rig.tweenTo).not.toHaveBeenCalled();
    });
  });

  it('cuts to the finale and back, and passes its flashes on through the gate', () => {
    goTo('pattern');
    store.getState().toggleFinale();
    push();
    run(1);
    expect(lastShown()?.[0]).toBe('finale');
    let last = 0;
    let rose = -Infinity;
    for (let at = 0; at < FINALE.seconds; at += FRAME_S) {
      store.getState().tick(FRAME_S);
      push();
      firework.update(FRAME_S);
      const flash = assembly.setFlash.mock.lastCall?.[0] as number;
      if (last === 0 && flash > 0) {
        expect(at - rose).toBeGreaterThanOrEqual(1);
        rose = at;
      }
      last = flash;
    }
    expect(rose).toBeGreaterThan(0);
    run(1);
    expect(lastShown()?.[0]).toBe('pair');
  });

  it('passes the flash of the breaking case on through the gate', () => {
    scrub(19.6);
    run(1);
    expect(assembly.setFlash.mock.lastCall?.[0]).toBeCloseTo(1);
    scrub(21);
    run(FRAME_S);
    scrub(19.6);
    run(0.5);
    expect(assembly.setFlash).toHaveBeenLastCalledWith(0);
  });

  describe('for a reader who asked for less motion', () => {
    beforeEach(async () => {
      vi.stubGlobal('matchMedia', () => ({ matches: true }));
      await open();
    });

    it('cuts at once, without a curtain, a camera move or a flash', () => {
      [8, 15, 19.6, 25].forEach((phase) => {
        scrub(phase);
        expect(firework.update(FRAME_S)).toBe(false);
        expect(firework.shown).toMatchObject({ view: viewOf(store.getState()), closed: 0 });
        expect(assembly.setFlash).toHaveBeenLastCalledWith(0);
      });
      goTo('pattern');
      expect(firework.update(FRAME_S)).toBe(false);
      expect(fake.rig.tweenTo).not.toHaveBeenCalled();
    });
  });
});
