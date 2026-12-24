import { describe, expect, it } from 'vitest';
import { CHAPTER_PRESET_IDS, FRAMING_IDS, MOMENT_IDS } from '../ids';
import { MOMENT_SPANS, orbitAt } from '../model';
import { PRESETS } from './presets';
import { createStationStore, loopOf } from './store';
import type { StationStoreState } from './store';

type ChapterId = (typeof CHAPTER_PRESET_IDS)[number];

const LAST = 126;

function storeOn(preset: ChapterId, phase?: number) {
  const store = createStationStore();
  store.getState().applyPreset(preset);
  if (phase !== undefined) store.getState().setPhase(phase);
  return store;
}

describe('space station store', () => {
  it('opens on the first chapter, playing, as a photograph', () => {
    expect(createStationStore().getState()).toMatchObject({
      phase: 0,
      playing: true,
      preset: 'flask',
      speed: 1,
      look: 'normal',
      turning: 'story',
      radiatorTemperature: null,
      view: { walls: true, coolant: false, labels: true },
    });
  });

  it('sets look, turning and views for each chapter and keeps the labels off', () => {
    const store = createStationStore();
    store.getState().setView({ labels: false });
    CHAPTER_PRESET_IDS.forEach((id) => {
      store.getState().setRadiatorTemperature(0);
      store.getState().applyPreset(id);
      const { look, setup, view, startAt } = PRESETS[id];
      expect(store.getState()).toMatchObject({ look, ...setup, phase: startAt });
      expect(store.getState().view).toEqual({ ...view, labels: false });
    });
  });

  it('keeps the run when a camera chip changes the view', () => {
    const store = storeOn('shine', 6);
    store.getState().setRadiatorTemperature(0);
    FRAMING_IDS.forEach((framing) => {
      store.getState().showFraming(framing);
      expect(store.getState()).toMatchObject({
        phase: 6,
        radiatorTemperature: 0,
        turning: 'on',
        speed: 0.5,
        playing: false,
      });
    });
  });

  it('keeps the look for the whole station and sets it for the other camera chips', () => {
    const store = storeOn('down');
    store.getState().showFraming('station');
    expect(store.getState().look).toBe('infrared');
    store.getState().showFraming('wall');
    expect(store.getState().look).toBe('normal');
    store.getState().showFraming('station');
    expect(store.getState().look).toBe('normal');
    store.getState().showFraming('loops');
    expect(store.getState().look).toBe('infrared');
  });

  it('plays every moment from its start', () => {
    MOMENT_IDS.forEach((moment) => {
      const store = storeOn('shine', 30);
      store.getState().setRadiatorTemperature(0);
      store.getState().showMoment(moment);
      const { start, look = 'infrared' } = MOMENT_SPANS[moment];
      expect(store.getState()).toMatchObject({
        phase: start,
        look,
        playing: true,
        radiatorTemperature: null,
      });
    });
  });

  it('plays the next chapter after the end but keeps a pause the reader chose', () => {
    const store = storeOn('swap', LAST);
    store.getState().tick(1);
    expect(store.getState()).toMatchObject({ phase: LAST, playing: false });
    store.getState().showFraming('station');
    expect(store.getState().playing).toBe(false);
    store.getState().applyPreset('down');
    expect(store.getState().playing).toBe(true);
    store.getState().pause();
    store.getState().applyPreset('shine');
    expect(store.getState().playing).toBe(false);
  });
});

describe('the loop B choice', () => {
  it.each([
    [0, 'running'],
    [47.95, 'running'],
    [48, 'stopped'],
    [119.95, 'stopped'],
    [120, 'running'],
    [LAST, 'running'],
  ] as const)('reads unit %s as %s', (phase, option) => {
    expect(loopOf({ phase })).toBe(option);
  });

  it.each([10, 123])('lets the pump run down before the reader who plays at unit %s', (phase) => {
    const store = storeOn('flask', phase);
    store.getState().setLoopB('stopped');
    expect(store.getState()).toMatchObject({ phase: 48, playing: true });
  });

  it.each([10, 123, LAST])('shows a still with the loop down when paused at unit %s', (phase) => {
    const store = storeOn('flask', phase);
    store.getState().pause();
    store.getState().setLoopB('stopped');
    expect(store.getState()).toMatchObject({ phase: 52, playing: false });
  });

  it.each([
    [52, 12],
    [81, 21],
    [103, 23],
  ])('goes back from unit %s to unit %s, under the same Sun', (phase, back) => {
    const store = storeOn('swap', phase);
    store.getState().setLoopB('running');
    expect(store.getState()).toMatchObject({ phase: back, playing: true });
    expect(loopOf(store.getState())).toBe('running');
    expect(orbitAt(back).angle).toBeCloseTo(orbitAt(phase).angle);
  });

  it('does nothing when the option is already on', () => {
    const store = storeOn('down', 60);
    store.getState().setLoopB('stopped');
    expect(store.getState().phase).toBe(60);
    store.getState().setPhase(20);
    store.getState().setLoopB('running');
    expect(store.getState().phase).toBe(20);
  });
});

describe('the temperature slider', () => {
  it('shows infrared, stops the run and stays inside its range', () => {
    const store = storeOn('shine', 6);
    store.getState().setLook('normal');
    store.getState().setRadiatorTemperature(90);
    expect(store.getState()).toMatchObject({
      radiatorTemperature: 10,
      look: 'infrared',
      phase: 6,
      playing: false,
    });
    store.getState().applyPreset('down');
    expect(store.getState()).toMatchObject({ radiatorTemperature: null, playing: true });
  });

  it('goes back to a running loop first when loop B stands', () => {
    const store = storeOn('shine', 63);
    store.getState().setRadiatorTemperature(-20);
    expect(store.getState()).toMatchObject({ phase: 23, radiatorTemperature: -20 });
  });

  it('keeps a pause the reader chose', () => {
    const store = storeOn('shine');
    store.getState().pause();
    store.getState().setRadiatorTemperature(0);
    store.getState().applyPreset('down');
    expect(store.getState().playing).toBe(false);
  });

  it.each([
    ['play', (state: StationStoreState) => state.play()],
    ['the play button', (state: StationStoreState) => state.togglePlaying()],
    ['the scrubber', (state: StationStoreState) => state.setPhase(8)],
    ['a step', (state: StationStoreState) => state.step(1)],
    ['a phase chip', (state: StationStoreState) => state.jumpToPhase('trip')],
    ['a moment chip', (state: StationStoreState) => state.showMoment('nightPass')],
    ['the loop choice', (state: StationStoreState) => state.setLoopB('stopped')],
    ['a new chapter', (state: StationStoreState) => state.applyPreset('down')],
  ])('hands the temperature back to the run with %s', (_, act) => {
    const store = storeOn('shine', 6);
    store.getState().setRadiatorTemperature(0);
    act(store.getState());
    expect(store.getState().radiatorTemperature).toBeNull();
  });
});
