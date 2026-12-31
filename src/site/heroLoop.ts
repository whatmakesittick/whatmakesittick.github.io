import { readerConnection, savesData } from '@core/connection';
import type { Scheme } from '@core/scheme';
import { activeScheme } from '@core/theme';
import { queryAll, requireElement } from '@core/ui/dom';
import { REDUCED_MOTION_QUERY } from '@core/ui/motion';
import { PLAYING_CLASS, createSilentLoop } from '@core/ui/silentLoop';
import { whenIdle } from './idle';
import { createScrubber, scrubTime } from './scrub';
import type { Scrubber } from './scrub';

const LOOP_SELECTOR = '[data-hero-loop]';
const MOTION_SOURCE_SELECTOR = 'source[media]';
const VIDEO_ATTRIBUTES = { class: 'hero-video', width: 960, height: 540 } as const;

function showStills(loop: HTMLElement): void {
  queryAll(loop, MOTION_SOURCE_SELECTOR).forEach((source) => source.removeAttribute('media'));
}

function playOnScreen(root: Document, loop: HTMLElement): void {
  const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY);
  let video: HTMLVideoElement | undefined;
  let videoScheme: Scheme | undefined;
  let scrubber: Scrubber | undefined;
  let onScreen = false;

  const dropStaleVideo = (scheme: Scheme | undefined) => {
    if (videoScheme === scheme) return;
    scrubber?.release();
    scrubber = undefined;
    video?.remove();
    video = undefined;
    videoScheme = undefined;
  };
  const addVideo = (scheme: Scheme) => {
    video = loop.appendChild(createSilentLoop(`hero/${scheme}.mp4`, VIDEO_ATTRIBUTES));
    videoScheme = scheme;
    scrubber = createScrubber(video);
  };
  const update = () => {
    const scheme = reducedMotion.matches ? undefined : activeScheme();
    dropStaleVideo(scheme);
    if (!onScreen) {
      video?.pause();
      return;
    }
    if (scheme && !video) addVideo(scheme);
    if (!scrubber?.active) video?.play().catch(() => undefined);
  };
  const scrub = ({ pointerType, clientX }: PointerEvent) => {
    if (pointerType !== 'mouse' || !video?.classList.contains(PLAYING_CLASS)) return;
    scrubber?.follow(scrubTime(clientX, loop.getBoundingClientRect()));
  };
  const playOn = () => {
    scrubber?.release();
    update();
  };

  loop.addEventListener('pointermove', scrub);
  loop.addEventListener('pointerleave', playOn);
  new IntersectionObserver((entries) => {
    onScreen = entries.at(-1)?.isIntersecting ?? onScreen;
    update();
  }).observe(loop);
  new MutationObserver(update).observe(root.documentElement, { attributeFilter: ['data-theme'] });
  reducedMotion.addEventListener('change', update);
}

export function mountHeroLoop(root: Document): void {
  const loop = requireElement(root, LOOP_SELECTOR);
  if (savesData(readerConnection())) showStills(loop);
  else whenIdle(() => playOnScreen(root, loop));
}
