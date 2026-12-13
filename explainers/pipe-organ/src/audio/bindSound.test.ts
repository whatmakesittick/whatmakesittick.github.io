import { describe, expect, it, vi } from 'vitest';
import { STOP_IDS } from '../ids';
import { MOMENTS } from '../model/note';
import type { VoiceSpec } from '../model/voices';
import { createPipeOrganStore } from '../state';
import { mountSound } from './bindSound';
import type { OrganPlayer } from './player';

function fakePlayer() {
  return {
    on: vi.fn(),
    off: vi.fn(),
    set: vi.fn<(voices: readonly VoiceSpec[]) => void>(),
    dispose: vi.fn(),
  } satisfies OrganPlayer;
}

function mounted(sound = true) {
  const player = fakePlayer();
  const store = createPipeOrganStore({ phase: MOMENTS.held, playing: false });
  store.getState().setView({ sound });
  const dispose = mountSound(store, () => player);
  const voices = () => player.set.mock.calls.at(-1)?.[0].map((voice) => voice.id);
  return { player, store, dispose, voices };
}

describe('mountSound', () => {
  it('stays silent while sound is off', () => {
    const { player, store } = mounted(false);
    store.getState().setPhase(MOMENTS.built);
    store.getState().applyPreset('stops');
    expect(player.on).not.toHaveBeenCalled();
    expect(player.set).not.toHaveBeenCalled();
  });

  it('turns on and off with the sound toggle', () => {
    const { player, store, voices } = mounted(false);
    store.getState().toggleView('sound');
    expect(player.on).toHaveBeenCalledTimes(1);
    expect(voices()).toEqual(['48:principal8:0']);
    store.getState().toggleView('sound');
    expect(player.off).toHaveBeenCalledTimes(1);
  });

  it('holds the voice while paused on a held key', () => {
    const { store, voices } = mounted();
    store.getState().tick(10);
    store.getState().setWindMm(100);
    expect(voices()).toEqual(['48:principal8:0']);
  });

  it('is empty after the pallet shuts, without the blower and without a stop', () => {
    const { store, voices } = mounted();
    store.getState().setPhase(MOMENTS.palletShut);
    expect(voices()).toEqual([]);
    store.getState().setPhase(MOMENTS.held);
    store.getState().setBlower(false);
    expect(voices()).toEqual([]);
    store.getState().setBlower(true);
    store.getState().setStops([]);
    expect(voices()).toEqual([]);
  });

  it('follows the stops and the note', () => {
    const { store, voices } = mounted();
    store.getState().setStops(STOP_IDS);
    expect(voices()).toHaveLength(8);
    store.getState().setStops(['trumpet8']);
    store.getState().setNote(60);
    expect(voices()).toEqual(['60:trumpet8:0']);
  });

  it('unsubscribes and disposes the player', () => {
    const { player, store, dispose } = mounted();
    dispose();
    player.set.mockClear();
    store.getState().setNote(60);
    expect(player.set).not.toHaveBeenCalled();
    expect(player.dispose).toHaveBeenCalledTimes(1);
  });
});
