import { readerConnection, savesData } from '../connection';
import { REDUCED_MOTION_QUERY } from './motion';
import { PLAYING_CLASS, createSilentLoop } from './silentLoop';

const COVER_SELECTOR = '[data-clip]';
const REST_MS = 100;
const FADE_MS = 220;
const CLIP_ATTRIBUTES = { class: 'card-clip', 'aria-hidden': 'true' } as const;

type Stop = () => void;

const stopNothing: Stop = () => undefined;

function coverAt(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  return target.closest('a')?.querySelector<HTMLElement>(COVER_SELECTOR) ?? null;
}

function removeClip(clip: HTMLVideoElement): void {
  clip.pause();
  clip.classList.remove(PLAYING_CLASS);
  window.setTimeout(() => {
    clip.removeAttribute('src');
    clip.load();
    clip.remove();
  }, FADE_MS);
}

function playAfterRest(cover: HTMLElement): Stop {
  let clip: HTMLVideoElement | undefined;
  const rest = window.setTimeout(() => {
    clip = cover.appendChild(createSilentLoop(cover.dataset.clip ?? '', CLIP_ATTRIBUTES));
    clip.play().catch(() => undefined);
  }, REST_MS);
  return () => {
    window.clearTimeout(rest);
    if (clip) removeClip(clip);
  };
}

export function mountCardClips(container: HTMLElement): void {
  if (savesData(readerConnection())) return;
  const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY);
  let shown: HTMLElement | null = null;
  let stop = stopNothing;

  const show = (cover: HTMLElement | null) => {
    if (cover === shown) return;
    stop();
    shown = cover;
    stop = cover && !reducedMotion.matches ? playAfterRest(cover) : stopNothing;
  };

  container.addEventListener('pointerover', ({ pointerType, target }) => {
    if (pointerType === 'mouse') show(coverAt(target));
  });
  container.addEventListener('pointerleave', () => show(null));
  container.addEventListener('focusin', ({ target }) => {
    if (target instanceof Element && target.matches(':focus-visible')) show(coverAt(target));
  });
  container.addEventListener('focusout', () => show(null));
}
