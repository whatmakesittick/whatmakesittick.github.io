import { clamp } from '@core/math';

export interface Scrubber {
  readonly active: boolean;
  follow(time: number): void;
  release(): void;
}

const SCRUB_ZONE = { start: 0.1, end: 0.78 } as const;
const ALL_APART_SECONDS = 7.6;
const EASE_MS = 90;
const FRAME_SECONDS = 1 / 30;

export function scrubTime(pointerX: number, { left, width }: Pick<DOMRect, 'left' | 'width'>) {
  const position = (pointerX - left) / width;
  const progress = (position - SCRUB_ZONE.start) / (SCRUB_ZONE.end - SCRUB_ZONE.start);
  return clamp(progress, 0, 1) * ALL_APART_SECONDS;
}

export function nearestStart(time: number, target: number, duration: number): number {
  const beforeZero = time - duration;
  return Math.abs(target - beforeZero) < Math.abs(target - time) ? beforeZero : time;
}

export function easeToward(time: number, target: number, elapsedMs: number): number {
  const next = target + (time - target) * Math.exp(-elapsedMs / EASE_MS);
  return Math.abs(target - next) < FRAME_SECONDS / 2 ? target : next;
}

export function createScrubber(video: HTMLVideoElement): Scrubber {
  let active = false;
  let target = 0;
  let eased = 0;
  let shown = 0;
  let steppedAt = 0;
  let frame: number | undefined;

  const seek = () => {
    const showsNewFrame = eased === target || Math.abs(eased - shown) >= FRAME_SECONDS;
    if (video.seeking || !showsNewFrame) return;
    shown = eased;
    video.currentTime = eased < 0 ? eased + video.duration : eased;
  };
  const step = (now: number) => {
    eased = easeToward(eased, target, Math.max(0, now - steppedAt));
    steppedAt = now;
    if (shown !== eased) seek();
    frame = shown === target ? undefined : requestAnimationFrame(step);
  };
  const start = () => {
    active = true;
    video.pause();
    eased = nearestStart(video.currentTime, target, video.duration);
    shown = eased;
  };

  return {
    get active() {
      return active;
    },
    follow(time) {
      target = time;
      if (!active) start();
      if (frame !== undefined) return;
      steppedAt = performance.now();
      frame = requestAnimationFrame(step);
    },
    release() {
      active = false;
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
    },
  };
}
