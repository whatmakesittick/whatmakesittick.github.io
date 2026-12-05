import { describe, expect, it, vi } from 'vitest';
import { diveAt } from '../model/dive';
import { MOMENTS } from '../model/moments';
import { PHASE_RANGES } from '../model/timeMap';
import { createWhaleStore } from '../state';
import { mountSound } from './bindSound';
import type { WhalePlayer } from './player';
import { PAUSED_RESET_CLOCK_S } from './pulses';
import { USUAL_CLICK_GAP_S } from '../model/physics';

function fakePlayer() {
  return {
    on: vi.fn(),
    off: vi.fn(),
    follow: vi.fn(),
    click: vi.fn(),
    coda: vi.fn(),
    blow: vi.fn(),
    resetRotation: vi.fn(),
    dispose: vi.fn(),
  } satisfies WhalePlayer;
}

function phaseWith(test: (units: number) => boolean, from = 0): number {
  for (let units = from; units <= PHASE_RANGES.ascend.end; units += 1)
    if (test(units)) return units;
  throw new Error('no phase');
}

const CLICKS_PHASE = phaseWith((units) => diveAt(units).sound === 'clicks');
const BUZZ_PHASE = phaseWith((units) => diveAt(units).sound === 'buzz');
const SILENT_PHASE = phaseWith((units) => diveAt(units).sound === 'silent');
const BLOW_PHASE = phaseWith(
  (units) => diveAt(units).blow !== null && diveAt(units - 1).blow === null,
  2,
);

function mounted(phase: number, { sound = true, playing = true } = {}) {
  const player = fakePlayer();
  const store = createWhaleStore({ phase, playing });
  store.getState().setView({ sound });
  let frame: (delta: number) => void = () => undefined;
  const stopFrames = vi.fn();
  const dispose = mountSound(
    store,
    (callback) => {
      frame = callback;
      return stopFrames;
    },
    () => player,
  );
  return { player, store, dispose, stopFrames, tick: (delta: number) => frame(delta) };
}

describe('music input', () => {
  it('follows the dive while the music view is on', () => {
    const { player } = mounted(BUZZ_PHASE);
    const dive = diveAt(BUZZ_PHASE);
    expect(player.follow).toHaveBeenLastCalledWith(
      expect.objectContaining({
        music: { phase: dive.phase, depthM: dive.depthM, sound: 'buzz' },
      }),
    );
  });

  it('sends none when the music view is off', () => {
    const { player, store } = mounted(BUZZ_PHASE);
    store.getState().setView({ music: false });
    expect(player.follow).toHaveBeenLastCalledWith(expect.objectContaining({ music: null }));
  });
});

describe('mountSound', () => {
  it('turns the player on and off with view.sound', () => {
    const { player, store } = mounted(CLICKS_PHASE, { sound: false });
    expect(player.on).not.toHaveBeenCalled();
    store.getState().setView({ sound: true });
    expect(player.on).toHaveBeenCalledTimes(1);
    store.getState().setView({ sound: false });
    expect(player.off).toHaveBeenCalled();
  });

  it('clicks once per pulse while playing in clicks', () => {
    const { player, tick } = mounted(CLICKS_PHASE);
    tick(USUAL_CLICK_GAP_S - PAUSED_RESET_CLOCK_S - 0.05);
    expect(player.click).not.toHaveBeenCalled();
    tick(0.1);
    expect(player.click).toHaveBeenCalledTimes(1);
  });

  it('does not click while paused, in buzz, in silence or with sound off', () => {
    const paused = mounted(CLICKS_PHASE, { playing: false });
    paused.tick(5);
    const buzz = mounted(BUZZ_PHASE);
    buzz.tick(5);
    const silent = mounted(SILENT_PHASE);
    silent.tick(5);
    const off = mounted(CLICKS_PHASE, { sound: false });
    off.tick(5);
    [paused, buzz, silent, off].forEach(({ player }) =>
      expect(player.click).not.toHaveBeenCalled(),
    );
  });

  it('resets the clock and rotation on a paused phase change', () => {
    const { player, store, tick } = mounted(CLICKS_PHASE, { playing: false });
    store.setState({ phase: CLICKS_PHASE + 1 });
    expect(player.resetRotation).toHaveBeenCalledTimes(1);
    store.setState({ playing: true });
    tick(USUAL_CLICK_GAP_S - PAUSED_RESET_CLOCK_S + 0.01);
    expect(player.click).toHaveBeenCalledTimes(1);
  });

  it('follows buzz and activity', () => {
    const { player, store } = mounted(BUZZ_PHASE);
    store.setState({ phase: BUZZ_PHASE + 1 });
    expect(player.follow).toHaveBeenLastCalledWith(
      expect.objectContaining({ active: true, buzz: true }),
    );
    store.setState({ playing: false });
    expect(player.follow).toHaveBeenLastCalledWith(expect.objectContaining({ active: false }));
  });

  it('blows once per new blow while playing and not on a paused scrub', () => {
    const { player, store } = mounted(BLOW_PHASE - 1, { playing: false });
    store.setState({ phase: BLOW_PHASE });
    expect(player.blow).not.toHaveBeenCalled();
    store.setState({ phase: BLOW_PHASE - 1 });
    store.setState({ playing: true });
    store.setState({ phase: BLOW_PHASE });
    expect(player.blow).toHaveBeenCalledTimes(1);
    store.setState({ phase: BLOW_PHASE + 0.01 });
    expect(player.blow).toHaveBeenCalledTimes(1);
  });

  it('plays the coda when playing across the first blow, not when scrubbing', () => {
    const playing = mounted(MOMENTS.firstBlow - 1);
    playing.store.setState({ phase: MOMENTS.firstBlow + 1 });
    expect(playing.player.coda).toHaveBeenCalledTimes(1);
    playing.store.setState({ phase: MOMENTS.firstBlow + 2 });
    expect(playing.player.coda).toHaveBeenCalledTimes(1);
    const scrubbed = mounted(MOMENTS.firstBlow - 1, { playing: false });
    scrubbed.store.setState({ phase: MOMENTS.firstBlow + 1 });
    expect(scrubbed.player.coda).not.toHaveBeenCalled();
  });

  it('plays the coda across the fluke-up too, only while playing', () => {
    const playing = mounted(MOMENTS.flukeUp - 1);
    playing.store.setState({ phase: MOMENTS.flukeUp + 1 });
    expect(playing.player.coda).toHaveBeenCalledTimes(1);
    const scrubbed = mounted(MOMENTS.flukeUp - 1, { playing: false });
    scrubbed.store.setState({ phase: MOMENTS.flukeUp + 1 });
    expect(scrubbed.player.coda).not.toHaveBeenCalled();
  });

  it('cleans everything up on dispose', () => {
    const { player, store, dispose, stopFrames } = mounted(CLICKS_PHASE);
    dispose();
    expect(stopFrames).toHaveBeenCalled();
    expect(player.dispose).toHaveBeenCalled();
    store.setState({ phase: CLICKS_PHASE + 1 });
    expect(player.follow).toHaveBeenCalledTimes(1);
  });
});
