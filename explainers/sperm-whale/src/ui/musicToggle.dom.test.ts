import { describe, expect, it } from 'vitest';
import { createWhaleStore } from '../state';
import { mountMusicToggle } from './musicToggle';

function dockWithMusic(): HTMLButtonElement {
  document.body.innerHTML = '<button data-view="music"></button>';
  return document.querySelector<HTMLButtonElement>('[data-view="music"]') as HTMLButtonElement;
}

describe('mountMusicToggle', () => {
  it('disables the music toggle while sound is off', () => {
    const button = dockWithMusic();
    const store = createWhaleStore();
    const stop = mountMusicToggle(document, store);
    expect(button.disabled).toBe(true);
    store.getState().setView({ sound: true });
    expect(button.disabled).toBe(false);
    stop();
  });
});
