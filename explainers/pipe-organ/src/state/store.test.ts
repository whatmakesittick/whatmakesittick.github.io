import { describe, expect, it } from 'vitest';
import { createPipeOrganStore } from './store';

describe('pipe organ store', () => {
  it('opens on the instrument chapter, playing and silent', () => {
    expect(createPipeOrganStore().getState()).toMatchObject({
      preset: 'instrument',
      phase: 0,
      playing: true,
      note: 48,
      stops: ['principal8'],
      blower: true,
      windMm: 70,
      view: { sound: false, wind: true, cutaway: true, labels: true },
    });
  });

  it('clamps and rounds the note and snaps the wind', () => {
    const store = createPipeOrganStore();
    store.getState().setNote(60.4);
    store.getState().setWindMm(83);
    expect(store.getState()).toMatchObject({ note: 60, windMm: 85 });
    store.getState().setNote(200);
    store.getState().setWindMm(10);
    expect(store.getState()).toMatchObject({ note: 96, windMm: 60 });
  });

  it('keeps the stops in order', () => {
    const store = createPipeOrganStore();
    store.getState().setStops(['trumpet8', 'octave4']);
    expect(store.getState().stops).toEqual(['octave4', 'trumpet8']);
    store.getState().toggleStop('principal8');
    expect(store.getState().stops).toEqual(['principal8', 'octave4', 'trumpet8']);
    store.getState().toggleStop('octave4');
    expect(store.getState().stops).toEqual(['principal8', 'trumpet8']);
  });

  it('resets the chapter controls but not the note or the sound', () => {
    const store = createPipeOrganStore();
    const state = () => store.getState();
    state().setNote(60);
    state().setView({ sound: true });
    state().setStops(['gedackt8']);
    state().setBlower(false);
    state().setWindMm(100);
    state().applyPreset('wind');
    expect(state()).toMatchObject({
      note: 60,
      view: { sound: true },
      stops: ['principal8'],
      blower: true,
      windMm: 70,
      phase: 700,
      playing: false,
    });
  });

  it('keeps the controls when the same chapter is applied again', () => {
    const store = createPipeOrganStore();
    store.getState().applyPreset('stops');
    store.getState().setStops(['trumpet8']);
    store.getState().applyPreset('stops');
    expect(store.getState().stops).toEqual(['trumpet8']);
  });
});
