import { afterEach, describe, expect, it, vi } from 'vitest';
import { bindScrubber } from '@core/ui/scrubber';
import { MOMENT_IDS, PRESET_IDS } from '../ids';
import type { PresetId } from '../ids';
import { BURST_FROM, MOMENTS, MOMENT_STILLS, STILLS } from '../model/phases';
import { momentAt } from '../model/playback';
import { BASE_TIMELINE } from '../timeline';
import { viewOf } from './derived';
import { PRESETS } from './presets';
import { createFireworkStore } from './store';

const END = 35;
const FADING = 32;
const SHELL_AT = 18;

function storeOn(preset: PresetId) {
  const store = createFireworkStore();
  store.getState().applyPreset(preset);
  return store;
}

function askForLessMotion(): void {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
}

describe('firework store', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('opens on the box, playing, with the shell cut open', () => {
    expect(createFireworkStore().getState()).toMatchObject({
      phase: 0,
      playing: true,
      preset: 'box',
      speed: 0.75,
      packing: 'ball',
      fuse: 5.5,
      air: 'on',
      angle: 'front',
      view: { cut: true, tint: false, labels: true },
    });
  });

  it('gives every chapter the show its text describes', () => {
    const store = createFireworkStore();
    PRESET_IDS.forEach((id) => {
      store.setState({ packing: 'ring', fuse: 2, air: 'off', angle: 'side' });
      store.getState().applyPreset(id);
      const { setup, startAt, speed, view } = PRESETS[id];
      expect(store.getState()).toMatchObject({ ...setup, phase: startAt, speed, view });
    });
  });

  it('shows the open burst while the fuse changes, and plays on in the next chapter', () => {
    const store = storeOn('fuse');
    store.getState().setFuse(3.2);
    expect(store.getState()).toMatchObject({ fuse: 3.2, phase: MOMENTS.ballOpen, playing: false });
    store.getState().setFuse(40);
    expect(store.getState().fuse).toBe(9);
    store.getState().setFuse(0);
    expect(store.getState().fuse).toBe(2);
    store.getState().applyPreset('round');
    expect(store.getState()).toMatchObject({ playing: true, fuse: 5.5 });
  });

  it('keeps a pause the reader chose', () => {
    const store = storeOn('fuse');
    store.getState().pause();
    store.getState().setFuse(3);
    store.getState().showMoment('ballOpen');
    store.getState().applyPreset('round');
    expect(store.getState()).toMatchObject({ playing: false, phase: STILLS.round });
  });

  it('shows the still when a chapter is paused before it has moved', () => {
    PRESET_IDS.forEach((id) => {
      const store = createFireworkStore();
      store.getState().applyPreset(id);
      store.getState().pause();
      expect(store.getState()).toMatchObject({ playing: false, phase: STILLS[id] });
    });
  });

  it('lets the scrubber leave the start of a chapter one step at a time', () => {
    PRESET_IDS.forEach((id) => {
      const store = createFireworkStore();
      store.getState().applyPreset(id);
      const input = document.createElement('input');
      input.type = 'range';
      const stop = bindScrubber(input, store, BASE_TIMELINE);
      const start = PRESETS[id].startAt ?? 0;
      store.getState().pause();
      store.getState().setPhase(start);
      [start + BASE_TIMELINE.step, start].forEach((phase) => {
        input.value = String(phase);
        input.dispatchEvent(new Event('input'));
        expect(store.getState().phase).toBeCloseTo(phase, 6);
      });
      stop();
    });
  });

  it('pauses in place once a chapter is under way', () => {
    const store = createFireworkStore();
    store.getState().applyPreset('star');
    store.setState({ phase: 23 });
    store.getState().pause();
    expect(store.getState()).toMatchObject({ playing: false, phase: 23 });
  });

  it('rests a paused reader on the still of every chapter, and plays on from there', () => {
    const store = createFireworkStore();
    store.getState().pause();
    PRESET_IDS.forEach((id) => {
      store.getState().applyPreset(id);
      expect(store.getState()).toMatchObject({ phase: STILLS[id], playing: false });
    });
    store.getState().play();
    expect(store.getState()).toMatchObject({ phase: STILLS.pattern, playing: true });
  });

  it('plays three moments on and rests on the others', () => {
    const store = storeOn('round');
    (['climbing', 'caseBreaks', 'starsLit'] as const).forEach((moment) => {
      store.getState().pause();
      store.getState().showMoment(moment);
      expect(store.getState()).toMatchObject({ phase: MOMENTS[moment], playing: true });
    });
    store.getState().showMoment('lastLight');
    expect(store.getState()).toMatchObject({ phase: MOMENTS.lastLight, playing: false });
  });

  it.each([FADING, END])('burns the burst again when a choice changes at unit %s', (phase) => {
    const store = storeOn('round');
    store.getState().setPhase(phase);
    store.getState().pause();
    store.getState().setPacking('ring');
    expect(store.getState()).toMatchObject({
      packing: 'ring',
      phase: MOMENTS.starsLit,
      playing: true,
    });
    store.getState().setPhase(phase);
    store.getState().setAir('off');
    expect(store.getState()).toMatchObject({ air: 'off', phase: MOMENTS.starsLit });
    store.getState().setPhase(phase);
    store.getState().setAngle('side');
    expect(store.getState()).toMatchObject({ angle: 'side', phase: MOMENTS.starsLit });
    store.getState().setPhase(phase);
    store.getState().setAngle('side');
    expect(store.getState().phase).toBe(phase);
  });

  it('only notes a choice while there is burst to see, and ignores the same one', () => {
    const store = storeOn('pattern');
    store.getState().setPhase(25);
    store.getState().pause();
    store.getState().setPacking('double');
    expect(store.getState()).toMatchObject({ packing: 'double', phase: 25, playing: false });
    store.getState().setPhase(END);
    store.getState().setPacking('double');
    store.getState().setAir('on');
    expect(store.getState().phase).toBe(END);
  });

  describe('choosing a pattern in the last chapter', () => {
    it.each([19.5, 25, FADING])('shows the new shell first when it plays at unit %s', (phase) => {
      const store = storeOn('pattern');
      store.getState().setPhase(phase);
      store.getState().setPacking('ring');
      expect(store.getState()).toMatchObject({ packing: 'ring', phase: SHELL_AT, playing: true });
      expect(viewOf(store.getState())).toBe('ride');
    });

    it('shows the new shell first after the end', () => {
      const store = storeOn('pattern');
      store.getState().tick(100);
      expect(store.getState()).toMatchObject({ phase: END, playing: false });
      store.getState().setPacking('star');
      expect(store.getState()).toMatchObject({ packing: 'star', phase: SHELL_AT, playing: true });
    });

    it('leaves over a second to look at the new shell before it breaks', () => {
      const seconds = (BURST_FROM - SHELL_AT) / PRESETS.pattern.speed;
      expect(seconds).toBeGreaterThanOrEqual(1.2);
      expect(seconds).toBeLessThanOrEqual(1.5);
    });

    it('plays on when the new shell is still to come', () => {
      const store = storeOn('pattern');
      store.getState().setPacking('spiral');
      expect(store.getState()).toMatchObject({
        packing: 'spiral',
        phase: PRESETS.pattern.startAt,
        playing: true,
      });
    });

    it.each([3, 18.5, 25, FADING])('changes it in place for a pause at unit %s', (phase) => {
      const store = storeOn('pattern');
      store.getState().setPhase(phase);
      store.getState().pause();
      store.getState().setPacking('smiley');
      expect(store.getState()).toMatchObject({ packing: 'smiley', phase, playing: false });
    });

    it('starts the burst, not the shell, for the air and the angle', () => {
      const store = storeOn('pattern');
      store.getState().setPhase(END);
      store.getState().setAngle('side');
      expect(store.getState()).toMatchObject({ phase: MOMENTS.starsLit, playing: true });
      store.getState().setPhase(25);
      store.getState().setAir('off');
      expect(store.getState()).toMatchObject({ phase: 25, playing: true });
    });
  });

  it('goes back to the stand when the shell is not in the picture', () => {
    const store = storeOn('box');
    store.getState().setPhase(4);
    store.getState().showInside(false);
    expect(store.getState()).toMatchObject({ phase: 4, playing: true, view: { cut: false } });
    store.getState().setPhase(25);
    store.getState().showTint(true);
    expect(store.getState()).toMatchObject({
      phase: STILLS.box,
      playing: false,
      view: { cut: false, tint: true, labels: true },
    });
    store.getState().applyPreset('launch');
    expect(store.getState().playing).toBe(true);
  });

  it('plays the next chapter after the end, also after a chip there', () => {
    const store = storeOn('box');
    store.getState().tick(100);
    expect(store.getState()).toMatchObject({ phase: END, playing: false });
    store.getState().applyPreset('launch');
    expect(store.getState().playing).toBe(true);
    store.getState().tick(100);
    store.getState().showMoment('inTube');
    expect(store.getState().playing).toBe(false);
    store.getState().applyPreset('fuse');
    expect(store.getState().playing).toBe(true);
  });

  describe('for a reader who asked for less motion', () => {
    it('rests on the still of every chapter and never plays by itself', () => {
      askForLessMotion();
      const store = createFireworkStore();
      expect(store.getState()).toMatchObject({ phase: STILLS.box, playing: false });
      PRESET_IDS.forEach((id) => {
        store.getState().applyPreset(id);
        expect(store.getState()).toMatchObject({ phase: STILLS[id], playing: false });
      });
    });

    it('stays still after a slider, a chip or a choice', () => {
      askForLessMotion();
      const store = storeOn('pattern');
      store.getState().setFuse(3);
      store.getState().showMoment('lastLight');
      store.getState().setPacking('ring');
      expect(store.getState()).toMatchObject({ phase: MOMENTS.ballOpen, playing: false });
      store.getState().applyPreset('star');
      expect(store.getState()).toMatchObject({ phase: STILLS.star, playing: false });
    });

    it('rests on the still for a new pattern, with the burst in the sky', () => {
      askForLessMotion();
      const store = storeOn('pattern');
      store.getState().setPacking('ring');
      expect(store.getState()).toMatchObject({ phase: STILLS.pattern, playing: false });
      expect(viewOf(store.getState())).toBe('pair');
      store.getState().play();
      store.getState().tick(100);
      store.getState().setPacking('star');
      expect(store.getState()).toMatchObject({ phase: STILLS.pattern, playing: false });
    });

    it('rests on every moment, with the case already open', () => {
      askForLessMotion();
      const store = storeOn('round');
      MOMENT_IDS.forEach((moment) => {
        store.getState().showMoment(moment);
        expect(store.getState()).toMatchObject({ phase: MOMENT_STILLS[moment], playing: false });
        expect(momentAt(store.getState().phase, MOMENT_STILLS)).toBe(moment);
      });
      expect(MOMENT_STILLS.caseBreaks).toBeGreaterThan(BURST_FROM);
    });

    it('rests again after a run the reader started has ended', () => {
      askForLessMotion();
      const store = storeOn('star');
      store.getState().play();
      store.getState().tick(100);
      store.getState().applyPreset('pattern');
      expect(store.getState()).toMatchObject({ phase: STILLS.pattern, playing: false });
    });
  });
});
