import { describe, expect, it } from 'vitest';
import { CHAPTER_PRESET_IDS, FRAMING_IDS } from '../ids';
import { MOMENTS } from '../model/phases';
import { FRAMING_PRESETS, PRESETS, isChipPreset } from './presets';
import { createFusionStore } from './store';
import type { FusionStoreState } from './store';

const IN_THE_END = 35;
const REPLAY_FROM = 28;

function storeOn(preset: (typeof CHAPTER_PRESET_IDS)[number]) {
  const store = createFusionStore();
  store.getState().applyPreset(preset);
  return store;
}

describe('fusion reactor store', () => {
  it('opens on the first chapter, playing, with the machine told to part', () => {
    expect(createFusionStore().getState()).toMatchObject({
      phase: 0,
      playing: true,
      preset: 'trap',
      speed: 1,
      twist: null,
      ending: 'clean',
      machine: 'parted',
      view: { magnets: true, plasma: true, fieldLines: false, particles: false, labels: true },
    });
  });

  it('opens the machine again each time the first chapter comes back, even paused', () => {
    const store = createFusionStore();
    const first = store.getState().openingRun;
    store.getState().applyPreset('leak');
    expect(store.getState()).toMatchObject({ openingRun: first, machine: 'closed' });
    store.getState().pause();
    store.getState().applyPreset('trap');
    expect(store.getState()).toMatchObject({ openingRun: first + 1, phase: 0, playing: false });
  });

  it('never moves the halves by the shot time', () => {
    const store = createFusionStore();
    const { openingRun } = store.getState();
    store.getState().setPhase(22);
    store.getState().setPhase(1);
    expect(store.getState()).toMatchObject({ openingRun, machine: 'parted' });
  });

  it('replays from just before the end when the ending changes there', () => {
    const store = storeOn('slip');
    store.getState().setPhase(IN_THE_END);
    store.getState().pause();
    store.getState().setEnding('clean');
    expect(store.getState()).toMatchObject({ ending: 'clean', phase: REPLAY_FROM, playing: true });
    store.getState().setPhase(38);
    store.getState().setEnding('disruption');
    expect(store.getState()).toMatchObject({ phase: REPLAY_FROM, playing: true });
  });

  it('only notes the ending before the end', () => {
    const store = storeOn('hot');
    store.getState().pause();
    store.getState().setEnding('disruption');
    expect(store.getState()).toMatchObject({ ending: 'disruption', phase: 11, playing: false });
  });

  it('sets the twist, the ending and the machine for each chapter', () => {
    const store = createFusionStore();
    CHAPTER_PRESET_IDS.forEach((id) => {
      store.getState().setTwist(0.9);
      store.getState().applyPreset(id);
      const { machine, setup } = PRESETS[id];
      expect(store.getState()).toMatchObject({ machine, ...setup });
    });
  });

  it('keeps the shot when a framing chip changes the view', () => {
    const store = storeOn('hot');
    store.getState().setTwist(0.7);
    store.getState().setPhase(IN_THE_END);
    store.getState().pause();
    FRAMING_IDS.forEach((framing) => {
      store.getState().showFraming(framing);
      expect(isChipPreset(FRAMING_PRESETS[framing])).toBe(true);
      expect(store.getState()).toMatchObject({
        phase: IN_THE_END,
        twist: 0.7,
        speed: 0.5,
        playing: false,
      });
    });
  });

  it('plays two moments on and holds the others until the next chapter', () => {
    const store = storeOn('hot');
    store.getState().showMoment('firstLight');
    expect(store.getState()).toMatchObject({ phase: MOMENTS.firstLight, playing: true });
    store.getState().showMoment('fullPower');
    expect(store.getState().playing).toBe(false);
    store.getState().showFraming('parted');
    expect(store.getState().playing).toBe(false);
    store.getState().applyPreset('meeting');
    expect(store.getState().playing).toBe(true);
  });

  it('picks the disruption for its moments', () => {
    const store = storeOn('slip');
    store.getState().setEnding('clean');
    store.getState().showMoment('heatLost');
    expect(store.getState()).toMatchObject({ ending: 'disruption', phase: MOMENTS.heatLost });
  });

  it('plays the next chapter after the end but keeps a pause the reader chose', () => {
    const store = storeOn('slip');
    store.getState().tick(100);
    expect(store.getState()).toMatchObject({ phase: 38, playing: false });
    store.getState().applyPreset('meeting');
    expect(store.getState().playing).toBe(true);
    store.getState().pause();
    store.getState().applyPreset('hot');
    expect(store.getState().playing).toBe(false);
  });

  it('keeps the twist inside the slider', () => {
    const store = createFusionStore();
    store.getState().setTwist(4);
    expect(store.getState().twist).toBe(1);
    store.getState().setTwist(null);
    expect(store.getState().twist).toBeNull();
  });

  it('rests at full power while a temperature is chosen', () => {
    const store = storeOn('hot');
    store.getState().setTwist(0);
    store.getState().setTemperature(500);
    expect(store.getState()).toMatchObject({
      temperature: 200,
      twist: null,
      phase: MOMENTS.fullPower,
      playing: false,
    });
    store.getState().showFraming('parted');
    expect(store.getState()).toMatchObject({ temperature: 200, playing: false });
    store.getState().applyPreset('meeting');
    expect(store.getState()).toMatchObject({ temperature: null, playing: true });
  });

  it('keeps a pause the reader chose after the temperature slider', () => {
    const store = storeOn('hot');
    store.getState().pause();
    store.getState().setTemperature(50);
    store.getState().applyPreset('meeting');
    expect(store.getState().playing).toBe(false);
  });

  it.each([
    ['a moment', (state: FusionStoreState) => state.showMoment('clearing')],
    ['the scrubber', (state: FusionStoreState) => state.setPhase(MOMENTS.fullPower)],
    ['a step', (state: FusionStoreState) => state.step(1)],
    ['a phase', (state: FusionStoreState) => state.jumpToPhase('heat')],
    ['play', (state: FusionStoreState) => state.play()],
    ['the play button', (state: FusionStoreState) => state.togglePlaying()],
    ['the twist', (state: FusionStoreState) => state.setTwist(null)],
  ])('hands the temperature back to the shot with %s', (_, act) => {
    const store = storeOn('hot');
    store.getState().setTemperature(50);
    act(store.getState());
    expect(store.getState().temperature).toBeNull();
  });
});
