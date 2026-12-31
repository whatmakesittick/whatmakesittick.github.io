import { html } from '@core/ui/dom';
import type { Attributes } from '@core/ui/dom';

export const PLAYING_CLASS = 'is-playing';

export function createSilentLoop(path: string, attributes: Attributes): HTMLVideoElement {
  const video = html('video', {
    ...attributes,
    src: `${import.meta.env.BASE_URL}${path}`,
    loop: true,
    playsinline: true,
    disablepictureinpicture: true,
  });
  video.muted = true;
  video.addEventListener('playing', () => video.classList.add(PLAYING_CLASS), { once: true });
  return video;
}
