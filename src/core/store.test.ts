import { describe, expect, it } from 'vitest';
import type { Playback, Preset, Timeline } from './explainer';
import { createExplainerStore } from './store';

const CYCLE = 100;

const timeline: Timeline = {
  cycle: CYCLE,
  step: 1,
  nudge: { fine: 1, coarse: 10 },
  labelKey: 'test.phase',
  phasesLabelKey: 'test.phases',
  formatPhase: (phase) => String(phase),
  describePhase: (phase) => String(phase),
  rate: (speed) => speed * 2,
  phases: [
    { id: 'first', start: 0, end: 50, labelKey: 'a', jumpLabelKey: 'a', tone: 'red' },
    { id: 'second', start: 50, end: 100, labelKey: 'b', jumpLabelKey: 'b', tone: 'blue' },
  ],
  speed: { min: 1, max: 20, step: 1, labelKey: 's', format: String, describe: String },
};

const oneShot: Timeline = { ...timeline, loop: false };

interface TestPreset extends Preset {
  colour?: string;
}

const presets: Record<string, TestPreset> = {
  intro: { view: { grid: true, labels: false }, speed: 5 },
  hold: { pauseAt: 25 },
  paint: { colour: 'green' },
  seek: { startAt: 60 },
  holdPastEnd: { pauseAt: 125 },
  seekBehindStart: { startAt: -10 },
};

interface Extension {
  colour: string;
  paint(colour: string): void;
}

function createTestStore(
  overrides: Partial<Playback & Extension> = {},
  storeTimeline: Timeline = timeline,
) {
  return createExplainerStore<Extension, TestPreset>(
    {
      timeline: storeTimeline,
      presets,
      defaults: { preset: 'intro', speed: 10, view: { grid: false, labels: true } },
      extend: (set) => ({ colour: 'white', paint: (colour) => set({ colour }) }),
      presetState: (preset, state) => ({ colour: preset.colour ?? state.colour }),
    },
    overrides,
  );
}

describe('createExplainerStore', () => {
  it('advances the phase at the timeline rate and wraps around the cycle', () => {
    const store = createTestStore({ phase: 90 });
    store.getState().tick(1);
    expect(store.getState().phase).toBe(10);
  });

  it('wraps seeking around the cycle', () => {
    const store = createTestStore();
    store.getState().setPhase(130);
    expect(store.getState().phase).toBe(30);
    store.getState().setPhase(-10);
    expect(store.getState().phase).toBe(90);
  });

  it('holds still when paused', () => {
    const store = createTestStore({ playing: false, phase: 40 });
    store.getState().tick(1);
    expect(store.getState().phase).toBe(40);
  });

  it('pauses when stepping or jumping to a phase', () => {
    const store = createTestStore();
    store.getState().step(-5);
    expect(store.getState()).toMatchObject({ phase: 95, playing: false });
    store.getState().play();
    store.getState().jumpToPhase('second');
    expect(store.getState()).toMatchObject({ phase: 50, playing: false });
  });

  it('keeps the speed within the timeline range', () => {
    const store = createTestStore();
    store.getState().setSpeed(100);
    expect(store.getState().speed).toBe(20);
    store.getState().setSpeed(0);
    expect(store.getState().speed).toBe(1);
  });

  it('merges and toggles view flags', () => {
    const store = createTestStore();
    store.getState().setView({ grid: true });
    store.getState().toggleView('labels');
    expect(store.getState().view).toEqual({ grid: true, labels: false });
  });

  it('applies preset playback, view and extension fields together', () => {
    const store = createTestStore();
    store.getState().setView({ extra: true });
    store.getState().applyPreset('paint');
    store.getState().applyPreset('intro');
    expect(store.getState()).toMatchObject({
      preset: 'intro',
      speed: 5,
      colour: 'green',
      view: { grid: true, labels: false, extra: true },
    });
  });

  it('resumes after a preset pause but keeps a pause made by hand', () => {
    const store = createTestStore();
    store.getState().applyPreset('hold');
    expect(store.getState()).toMatchObject({ phase: 25, playing: false, pausedByPreset: true });
    store.getState().applyPreset('intro');
    expect(store.getState().playing).toBe(true);
    store.getState().pause();
    store.getState().applyPreset('paint');
    expect(store.getState().playing).toBe(false);
  });

  it('keeps a pause made before a preset pause, as reduced motion starts the page', () => {
    const store = createTestStore();
    store.getState().pause();
    store.getState().applyPreset('hold');
    expect(store.getState()).toMatchObject({ phase: 25, playing: false, pausedByPreset: false });
    store.getState().applyPreset('seek');
    expect(store.getState()).toMatchObject({ phase: 60, playing: false });
    store.getState().applyPreset('intro');
    expect(store.getState().playing).toBe(false);
  });

  it('resumes after two preset pauses in a row', () => {
    const store = createTestStore();
    store.getState().applyPreset('hold');
    store.getState().applyPreset('holdPastEnd');
    expect(store.getState().pausedByPreset).toBe(true);
    store.getState().applyPreset('seek');
    expect(store.getState().playing).toBe(true);
  });

  it('seeks to a preset start and keeps playing', () => {
    const store = createTestStore({ phase: 10 });
    store.getState().applyPreset('seek');
    expect(store.getState()).toMatchObject({ phase: 60, playing: true, pausedByPreset: false });
  });

  it('seeks to a preset start and keeps a pause made by hand', () => {
    const store = createTestStore();
    store.getState().pause();
    store.getState().applyPreset('seek');
    expect(store.getState()).toMatchObject({ phase: 60, playing: false });
  });

  it('resumes after a preset pause when the next preset only seeks', () => {
    const store = createTestStore();
    store.getState().applyPreset('hold');
    store.getState().applyPreset('seek');
    expect(store.getState()).toMatchObject({ phase: 60, playing: true, pausedByPreset: false });
  });

  it('wraps preset phases into the cycle', () => {
    const store = createTestStore();
    store.getState().applyPreset('holdPastEnd');
    expect(store.getState().phase).toBe(25);
    store.getState().applyPreset('seekBehindStart');
    expect(store.getState().phase).toBe(90);
  });

  it('exposes the extension actions and counts camera resets', () => {
    const store = createTestStore();
    store.getState().paint('black');
    store.getState().resetCamera();
    expect(store.getState()).toMatchObject({ colour: 'black', cameraResetToken: 1 });
  });

  it('rehearses the whole cycle of a preset without touching the state', () => {
    const store = createTestStore({ phase: 40 });
    const before = store.getState();
    const states = store.rehearse('paint');
    expect(states.every(({ preset, colour }) => preset === 'paint' && colour === 'green')).toBe(
      true,
    );
    expect(states[0]?.phase).toBe(0);
    expect(Math.max(...states.map(({ phase }) => phase))).toBeGreaterThan(CYCLE * 0.99);
    expect(store.getState()).toBe(before);
  });

  it('rehearses the current state when no preset is named', () => {
    const store = createTestStore();
    store.getState().paint('blue');
    expect(store.rehearse().every(({ colour }) => colour === 'blue')).toBe(true);
  });

  it('rejects unknown presets and phases', () => {
    const store = createTestStore();
    expect(() => store.getState().applyPreset('missing')).toThrow('Unknown preset');
    expect(() => store.getState().jumpToPhase('missing')).toThrow('Unknown phase');
  });
});

describe('createExplainerStore with a timeline that stops at the end', () => {
  it('stops at the end instead of wrapping around', () => {
    const store = createTestStore({ phase: 90 }, oneShot);
    store.getState().tick(1);
    expect(store.getState()).toMatchObject({ phase: 100, playing: false });
  });

  it('keeps playing before the end', () => {
    const store = createTestStore({ phase: 40 }, oneShot);
    store.getState().tick(1);
    expect(store.getState()).toMatchObject({ phase: 60, playing: true });
  });

  it('restarts from the beginning when played at the end', () => {
    const store = createTestStore({ phase: 100, playing: false }, oneShot);
    store.getState().play();
    expect(store.getState()).toMatchObject({ phase: 0, playing: true });
    store.getState().setPhase(100);
    store.getState().pause();
    store.getState().togglePlaying();
    expect(store.getState()).toMatchObject({ phase: 0, playing: true });
  });

  it('resumes from the same phase when played before the end', () => {
    const store = createTestStore({ phase: 40, playing: false }, oneShot);
    store.getState().togglePlaying();
    expect(store.getState()).toMatchObject({ phase: 40, playing: true });
  });

  it('clamps seeking and stepping to the timeline', () => {
    const store = createTestStore({}, oneShot);
    store.getState().setPhase(150);
    expect(store.getState().phase).toBe(100);
    store.getState().setPhase(-5);
    expect(store.getState().phase).toBe(0);
    store.getState().step(-5);
    expect(store.getState().phase).toBe(0);
    store.getState().step(200);
    expect(store.getState().phase).toBe(100);
  });

  it('clamps preset phases to the timeline', () => {
    const store = createTestStore({}, oneShot);
    store.getState().applyPreset('holdPastEnd');
    expect(store.getState().phase).toBe(100);
    store.getState().applyPreset('seekBehindStart');
    expect(store.getState().phase).toBe(0);
  });
});
