import type { Disposer } from '@core/ui/disposers';
import type { SpeechInputs } from '../model/speech';
import { voiceSpecs } from '../model/voices';
import { createOrganPlayer } from './player';
import type { OrganPlayer } from './player';

export interface SoundSnapshot extends SpeechInputs {
  view: { sound: boolean };
}

export interface SoundStore {
  getState(): SoundSnapshot;
  subscribe(listener: (state: SoundSnapshot, prev: SoundSnapshot) => void): () => void;
}

export type PlayerFactory = () => OrganPlayer;

function switchPlayer(player: OrganPlayer, sound: boolean): void {
  if (sound) player.on();
  else player.off();
}

function follow(player: OrganPlayer, state: SoundSnapshot): void {
  if (state.view.sound) player.set(voiceSpecs(state));
}

export function mountSound(
  store: SoundStore,
  createPlayer: PlayerFactory = createOrganPlayer,
): Disposer {
  const player = createPlayer();
  const initial = store.getState();
  if (initial.view.sound) player.on();
  follow(player, initial);
  const unsubscribe = store.subscribe((state, prev) => {
    if (state.view.sound !== prev.view.sound) switchPlayer(player, state.view.sound);
    follow(player, state);
  });
  return () => {
    unsubscribe();
    player.dispose();
  };
}
