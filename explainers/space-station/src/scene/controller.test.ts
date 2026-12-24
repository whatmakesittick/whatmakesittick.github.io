import { Object3D } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PresetId } from '../ids';
import { PRESETS, createAssemblyState, createStationStore } from '../state';
import type { StationStore } from '../state';
import { StationController } from './controller';
import type { DetailBuilder, DetailId, Shot } from './parts/detail';
import { fakeShell } from './testing';

const FRAME_S = 0.1;
const GLIDE_S = 2.4;
const LONG_MS = 60_000;

const files = vi.hoisted(() => ({
  inside: vi.fn<() => Promise<DetailBuilder>>(),
  site: vi.fn<() => Promise<DetailBuilder>>(),
}));
const assembly = vi.hoisted(() => ({
  shots: [] as Shot[],
  details: [] as DetailId[],
}));

vi.mock('./detailFiles', () => ({ DETAIL_FILES: files }));

vi.mock('@core/scene/warmUp', () => ({
  whenIdle: (callback: () => void) => {
    callback();
    return () => {};
  },
}));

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
          update: (_: number, shot: Shot) => {
            assembly.shots.push(shot);
            return false;
          },
          labelAnchors: () => new Map([['pump', new Object3D()]]),
          region: (id: keyof typeof REGION_BOXES) => regionFromSpec(REGION_BOXES[id]),
          addDetail: (id: DetailId) => Promise.resolve(void assembly.details.push(id)),
          compileDetailsWith: (compile: (object: Object3D) => Promise<unknown>) =>
            void compile(new Group()),
          dispose: () => {},
        };
      })(),
  };
});

const build = vi.fn() as unknown as DetailBuilder;
const offline = () => Promise.reject(new Error('offline'));

describe('space station controller', () => {
  let store: StationStore;
  let fake: ReturnType<typeof fakeShell>;
  let station: StationController;
  let quality: { software: boolean };

  beforeEach(async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('min-width') }));
    files.inside.mockReset().mockResolvedValue(build);
    files.site.mockReset().mockResolvedValue(build);
    assembly.shots.length = 0;
    assembly.details.length = 0;
    store = createStationStore();
    quality = { software: false };
    fake = fakeShell(quality);
    station = new StationController(fake.shell);
    await station.build(createAssemblyState(store.getState()));
    station.views.frame('station', false);
  });

  afterEach(() => {
    station.dispose();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  function show(preset: PresetId): void {
    store.getState().applyPreset(preset);
    station.setState(createAssemblyState(store.getState()));
    station.views.frame(PRESETS[preset].camera, true);
  }

  function run(seconds: number): void {
    for (let time = 0; time < seconds - FRAME_S / 2; time += FRAME_S) station.update(FRAME_S);
  }

  it('compiles the materials while the station is built, not in the first frame', () => {
    expect(fake.compileAsync).toHaveBeenCalledWith(
      expect.any(Object3D),
      fake.camera,
      expect.anything(),
    );
  });

  it('glides to the next chapter without a cut and then rests', () => {
    const far = fake.distance();
    show('box');
    const steps: number[] = [];
    for (let time = 0; time < GLIDE_S; time += FRAME_S) {
      const before = fake.camera.position.clone();
      station.update(FRAME_S);
      steps.push(fake.camera.position.distanceTo(before));
    }
    expect(Math.max(...steps)).toBeLessThan(far / 5);
    expect(fake.distance()).toBeLessThan(8);
    expect(station.update(FRAME_S)).toBe(false);
  });

  it('holds the labels back until the camera is nearly there', async () => {
    station.update(FRAME_S);
    await vi.waitFor(() => expect(station.labelledParts()).toContain('fluidLines'));
    show('box');
    run(1);
    expect(station.labelledParts()).toEqual([]);
    run(1);
    expect(station.labelledParts()).toContain('pump');
  });

  it('takes the repair out of the views of the crew modules once the camera is there', () => {
    const hidesAfter = (seconds: number) => {
      run(seconds);
      return assembly.shots[assembly.shots.length - 1].hidesRepair;
    };
    show('wall');
    expect(hidesAfter(GLIDE_S / 2)).toBe(false);
    expect(hidesAfter(GLIDE_S)).toBe(true);
    show('swap');
    expect(hidesAfter(FRAME_S)).toBe(false);
  });

  it('jumps for readers who asked for less motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    for (const preset of ['box', 'shine', 'swap', 'wallView'] as const) {
      show(preset);
      const framed = fake.camera.position.clone();
      expect(station.update(FRAME_S)).toBe(false);
      expect(fake.camera.position.distanceTo(framed)).toBeCloseTo(0);
    }
  });

  it('jumps where a software renderer would draw only a few frames of the glide', () => {
    quality.software = true;
    show('box');
    expect(station.update(FRAME_S)).toBe(false);
    expect(fake.distance()).toBeLessThan(8);
  });

  it('gives the camera to the reader who grabs it', () => {
    show('box');
    run(1);
    fake.grab();
    const held = fake.camera.position.clone();
    run(1);
    expect(fake.camera.position.distanceTo(held)).toBeCloseTo(0);
  });

  it('loads each close part once, after the first frame, and labels them', async () => {
    expect(files.site).not.toHaveBeenCalled();
    run(0.5);
    await vi.waitFor(() => expect(station.labelledParts()).toContain('fluidLines'));
    show('box');
    run(GLIDE_S);
    expect(files.inside).toHaveBeenCalledOnce();
    expect(files.site).toHaveBeenCalledOnce();
    expect(assembly.details).toEqual(['inside', 'site']);
    expect(fake.labels.attach.mock.lastCall?.[0].has('pump')).toBe(true);
  });

  it('shows the part that arrives and keeps asking for the one that does not', async () => {
    vi.useFakeTimers();
    files.inside.mockImplementation(offline);
    show('box');
    run(GLIDE_S);
    await vi.advanceTimersByTimeAsync(1);
    expect(assembly.details).toEqual(['site']);
    expect(station.labelledParts()).toContain('pump');
    expect(station.labelledParts()).not.toContain('coldPlate');
    files.inside.mockResolvedValue(build);
    await vi.advanceTimersByTimeAsync(LONG_MS);
    expect(assembly.details).toEqual(['site', 'inside']);
    expect(station.labelledParts()).toContain('coldPlate');
  });

  it('stays usable without the close parts and asks again at the next chapter', async () => {
    vi.useFakeTimers();
    files.inside.mockImplementation(offline);
    files.site.mockImplementation(offline);
    run(0.5);
    await vi.advanceTimersByTimeAsync(LONG_MS);
    expect(station.labelledParts()).toContain('radiatorsB');
    expect(station.labelledParts()).not.toContain('fluidLines');
    files.site.mockResolvedValue(build);
    show('swap');
    run(GLIDE_S);
    await vi.advanceTimersByTimeAsync(1);
    expect(assembly.details).toEqual(['site']);
    expect(station.labelledParts()).toContain('fluidLines');
  });

  it('stops asking once the page is gone', async () => {
    vi.useFakeTimers();
    files.inside.mockImplementation(offline);
    files.site.mockImplementation(offline);
    run(0.5);
    await vi.advanceTimersByTimeAsync(1);
    station.dispose();
    await vi.advanceTimersByTimeAsync(LONG_MS);
    expect(files.inside).toHaveBeenCalledOnce();
    expect(files.site).toHaveBeenCalledOnce();
  });
});
