import { describe, expect, it } from 'vitest';
import { CYCLE_SECONDS, MOMENTS, PRESSURE_SHARES } from '../model';
import { PRESETS, chapterOf, cutOf } from './presets';
import { CHAPTER_CONTROL_DEFAULTS, createTunnelStore, snapSupportShare } from './store';

describe('tunnel boring machine store', () => {
  it('opens at the start of the push, playing, in front of the head', () => {
    const state = createTunnelStore().getState();
    expect(state).toMatchObject({
      phase: 0,
      playing: true,
      preset: 'cutterhead',
      speed: 1,
      soil: 'sand',
      supportShare: 0.3,
    });
    expect(state.view).toEqual({ ground: true, flow: false, forces: false, labels: true });
    expect(PRESETS[state.preset].camera).toBe('faceFront');
  });

  it('holds a still first frame when paused before it plays', () => {
    const store = createTunnelStore();
    store.getState().pause();
    store.getState().tick(1);
    expect(store.getState()).toMatchObject({ phase: 0, playing: false, preset: 'cutterhead' });
  });

  it('stops once at the end of the run', () => {
    const store = createTunnelStore({ phase: CYCLE_SECONDS - 0.1 });
    store.getState().tick(1);
    expect(store.getState()).toMatchObject({ phase: CYCLE_SECONDS, playing: false });
  });

  it('snaps the support share to the slider steps within its range', () => {
    expect(snapSupportShare(0.305)).toBe(0.3);
    expect(snapSupportShare(0.311)).toBe(0.32);
    expect(snapSupportShare(PRESSURE_SHARES.low)).toBe(-0.4);
    expect(snapSupportShare(-1)).toBe(-0.5);
    expect(snapSupportShare(2)).toBe(1.5);
  });

  it('resets the support share on a chapter change and keeps the soil', () => {
    const store = createTunnelStore();
    store.getState().applyPreset('pressure');
    store.getState().setSoil('clay');
    store.getState().setSupportShare(PRESSURE_SHARES.high);
    store.getState().applyPreset('push');
    expect(store.getState()).toMatchObject({ ...CHAPTER_CONTROL_DEFAULTS, soil: 'clay' });
  });

  it('keeps the support share and the phase when a chapter switches its framing', () => {
    const store = createTunnelStore();
    store.getState().applyPreset('breakthrough');
    store.getState().setSupportShare(PRESSURE_SHARES.low);
    store.getState().setPhase(MOMENTS.cracks);
    store.getState().applyPreset('shaftTop');
    store.getState().applyPreset('behindHead');
    expect(store.getState()).toMatchObject({ phase: MOMENTS.cracks, supportShare: -0.4 });
    store.getState().applyPreset('tail');
    store.getState().setSupportShare(1);
    store.getState().applyPreset('long');
    expect(store.getState().supportShare).toBe(1);
  });

  it('seeks each chapter to its start and keeps a pause', () => {
    const store = createTunnelStore();
    store.getState().pause();
    store.getState().applyPreset('breakthrough');
    expect(store.getState()).toMatchObject({ phase: 106, playing: false, speed: 1 });
    expect(MOMENTS.firstDust - store.getState().phase).toBe(7);
    store.getState().applyPreset('ring');
    expect(store.getState().phase).toBe(48);
  });

  it('maps the framing chips to their chapters and every view to its cut', () => {
    expect(chapterOf('long')).toBe('tail');
    expect(chapterOf('shaftTop')).toBe('breakthrough');
    expect(chapterOf('behindHead')).toBe('breakthrough');
    expect(chapterOf('ring')).toBe('ring');
    expect(cutOf('cutterhead')).toBe('face');
    expect(cutOf('pressure')).toBe('section');
    expect(cutOf('breakthrough')).toBe('none');
  });

  it('shows at most four labels in every preset', () => {
    Object.values(PRESETS).forEach((preset) => expect(preset.labels.length).toBeLessThanOrEqual(4));
  });
});
