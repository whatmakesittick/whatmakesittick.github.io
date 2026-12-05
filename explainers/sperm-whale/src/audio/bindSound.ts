import type { Disposer } from '@core/ui/disposers';
import { MOMENTS } from '../model/moments';
import { diveAt } from '../model/dive';
import { daylightShare } from '../model/physics';
import type { WhaleStore } from '../state';
import { PulseClock } from './pulses';
import { audioGraphState, createWhalePlayer } from './player';
import type { WhalePlayer } from './player';

const CODA_MOMENTS = [MOMENTS.flukeUp, MOMENTS.firstBlow];

export type FrameHook = (callback: (deltaSeconds: number) => void) => () => void;
export type PlayerFactory = () => WhalePlayer;

const QA_QUERY = 'qa';

function qaEnabled(): boolean {
  return import.meta.env.DEV || new URLSearchParams(globalThis.location?.search).has(QA_QUERY);
}

type Snapshot = ReturnType<WhaleStore['getState']>;

class SoundBinding {
  private readonly clock = new PulseClock();
  private lastBlow: number | null = null;

  private readonly store: WhaleStore;
  private readonly player: WhalePlayer;

  constructor(store: WhaleStore, player: WhalePlayer) {
    this.store = store;
    this.player = player;
  }

  start(): void {
    const state = this.store.getState();
    this.syncSwitch(state);
    this.follow(state);
  }

  frame = (deltaSeconds: number): void => {
    const state = this.store.getState();
    if (!state.playing) return;
    const clicks = this.clock.advance(deltaSeconds, diveAt(state.phase).sound);
    if (clicks > 0 && state.view.sound) this.player.click();
  };

  change = (state: Snapshot, prev: Snapshot): void => {
    if (state.view.sound !== prev.view.sound) this.syncSwitch(state);
    if (state.phase !== prev.phase && !state.playing) this.rewind(state);
    this.follow(state);
    if (!state.view.sound || !state.playing) return;
    this.sound(state, prev);
  };

  private syncSwitch(state: Snapshot): void {
    this.lastBlow = diveAt(state.phase).blow?.index ?? null;
    if (state.view.sound) this.player.on();
    else this.player.off();
  }

  private rewind(state: Snapshot): void {
    this.clock.reset();
    this.player.resetRotation();
    this.lastBlow = diveAt(state.phase).blow?.index ?? null;
  }

  private follow(state: Snapshot): void {
    const dive = diveAt(state.phase);
    this.player.follow({
      active: state.view.sound && state.playing,
      buzz: dive.sound === 'buzz',
      daylight: daylightShare(dive.depthM),
    });
  }

  private sound(state: Snapshot, prev: Snapshot): void {
    const blow = diveAt(state.phase).blow;
    if (blow && blow.index !== this.lastBlow) this.player.blow();
    if (blow) this.lastBlow = blow.index;
    const crossed = CODA_MOMENTS.some((moment) => prev.phase < moment && state.phase >= moment);
    if (crossed && prev.playing) this.player.coda();
  }
}

export function mountSound(
  store: WhaleStore,
  onFrame: FrameHook,
  createPlayer: PlayerFactory = createWhalePlayer,
): Disposer {
  const player = createPlayer();
  const binding = new SoundBinding(store, player);
  binding.start();
  const unsubscribe = store.subscribe(binding.change);
  const stopFrames = onFrame(binding.frame);
  if (qaEnabled()) Object.assign(globalThis, { __whaleAudioState: audioGraphState });
  return () => {
    unsubscribe();
    stopFrames();
    player.dispose();
    Reflect.deleteProperty(globalThis, '__whaleAudioState');
  };
}
