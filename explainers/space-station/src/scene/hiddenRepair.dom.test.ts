import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRESETS } from '../state';
import { StationController } from './controller';
import { assemblyStateAt, fakeShell } from './testing';

const FRAME_S = 0.1;
const GLIDE_S = 2.4;
const BUILD_MS = 20_000;
const OLD_PUMP_ON_ITS_WAY = 85;
const REPAIR = ['walker-striped', 'walker-plain', 'station-arm'] as const;

vi.mock('@core/scene/warmUp', () => ({
  whenIdle: (callback: () => void) => {
    callback();
    return () => {};
  },
}));

describe('a paused repair in front of the open modules', () => {
  let fake: ReturnType<typeof fakeShell>;
  let station: StationController;
  let picture: boolean[];

  const isInScene = () => REPAIR.map((name) => fake.scene.getObjectByName(name)?.visible);

  function frame(): boolean {
    const asksForFrame = station.update(FRAME_S);
    if (asksForFrame) picture = isInScene() as boolean[];
    return asksForFrame;
  }

  function show(preset: 'swap' | 'wallView'): void {
    station.setState(assemblyStateAt(preset, OLD_PUMP_ON_ITS_WAY));
    station.views.frame(PRESETS[preset].camera, true);
  }

  function rest(): void {
    for (let frames = 0; frame() && frames < 100; frames += 1);
  }

  beforeAll(async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('min-width') }));
    const quality = { software: true };
    fake = fakeShell(quality);
    station = new StationController(fake.shell);
    await station.build(assemblyStateAt('swap', OLD_PUMP_ON_ITS_WAY));
    quality.software = false;
    station.update(FRAME_S);
    const hasWalkers = () => expect(station.labelledParts()).toContain('walkers');
    await vi.waitFor(hasWalkers, { timeout: BUILD_MS });
  }, BUILD_MS);

  afterAll(() => {
    station.dispose();
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    show('swap');
    rest();
  });

  it('is gone from the last picture once the camera has arrived', () => {
    expect(isInScene()).toEqual([true, true, true]);
    show('wallView');
    rest();
    expect(isInScene()).toEqual([false, false, false]);
    expect(picture).toEqual([false, false, false]);
  });

  it('goes as soon as the reader takes the camera on its way', () => {
    show('wallView');
    for (let time = 0; time < GLIDE_S / 2; time += FRAME_S) frame();
    expect(picture).toEqual([true, true, true]);
    fake.grab();
    expect(frame()).toBe(true);
    expect(picture).toEqual([false, false, false]);
  });

  it('is back in the first frame of the way to the work site', () => {
    show('wallView');
    rest();
    show('swap');
    expect(frame()).toBe(true);
    expect(picture).toEqual([true, true, true]);
  });
});
