import { CARD_CLIP_FILE } from '@core/manifest';
import { requireElement } from '@core/ui/dom';
import { REDUCED_MOTION_QUERY } from '@core/ui/motion';
import { CATALOGUE_SELECTOR } from './cards';
import { CARD_COVER_SELECTOR, CARD_ITEM_SELECTOR, CARD_SELECTOR } from './catalogueMarkup';
import { readerConnection, savesData } from './connection';
import { PLAYING_CLASS, createSilentLoop } from './silentLoop';

const REST_MS = 100;
const FADE_MS = 220;
const CLIP_ATTRIBUTES = { class: 'card-clip', 'aria-hidden': 'true' } as const;

type Stop = () => void;

const stopNothing: Stop = () => undefined;

function cardAt(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element ? target.closest<HTMLElement>(CARD_SELECTOR) : null;
}

function createClip(card: HTMLElement): HTMLVideoElement {
  const slug = card.closest<HTMLElement>(CARD_ITEM_SELECTOR)?.dataset.slug;
  return createSilentLoop(`${slug}/${CARD_CLIP_FILE}`, CLIP_ATTRIBUTES);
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

function playAfterRest(card: HTMLElement): Stop {
  let clip: HTMLVideoElement | undefined;
  const rest = window.setTimeout(() => {
    clip = requireElement(card, CARD_COVER_SELECTOR).appendChild(createClip(card));
    clip.play().catch(() => undefined);
  }, REST_MS);
  return () => {
    window.clearTimeout(rest);
    if (clip) removeClip(clip);
  };
}

export function mountCardClips(root: Document): void {
  if (savesData(readerConnection())) return;
  const container = requireElement(root, CATALOGUE_SELECTOR);
  const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY);
  let shown: HTMLElement | null = null;
  let stop = stopNothing;

  const show = (card: HTMLElement | null) => {
    if (card === shown) return;
    stop();
    shown = card;
    stop = card && !reducedMotion.matches ? playAfterRest(card) : stopNothing;
  };

  container.addEventListener('pointerover', ({ pointerType, target }) => {
    if (pointerType === 'mouse') show(cardAt(target));
  });
  container.addEventListener('pointerleave', () => show(null));
  container.addEventListener('focusin', ({ target }) => {
    if (target instanceof Element && target.matches(':focus-visible')) show(cardAt(target));
  });
  container.addEventListener('focusout', () => show(null));
}
