import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Scheme } from '@core/scheme';
import { mountHeroLoop } from './heroLoop';

const PICTURES = `
  <div data-hero-loop>
    <picture><source media="(prefers-reduced-motion: reduce)" srcset="/dark-still.webp"></picture>
    <picture><source media="(prefers-reduced-motion: reduce)" srcset="/light-still.webp"></picture>
  </div>`;

class ManualIntersectionObserver {
  static latest: ManualIntersectionObserver | undefined;
  private readonly callback: IntersectionObserverCallback;

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
    ManualIntersectionObserver.latest = this;
  }

  observe(): void {}

  show(isIntersecting: boolean): void {
    const entry = { isIntersecting } as IntersectionObserverEntry;
    this.callback([entry], this as unknown as IntersectionObserver);
  }
}

class DisposableMutationObserver extends MutationObserver {
  private static readonly created: MutationObserver[] = [];

  constructor(callback: MutationCallback) {
    super(callback);
    DisposableMutationObserver.created.push(this);
  }

  static disposeAll(): void {
    DisposableMutationObserver.created.splice(0).forEach((observer) => observer.disconnect());
  }
}

class MotionPreference extends EventTarget {
  matches: boolean;

  constructor(reduced: boolean) {
    super();
    this.matches = reduced;
  }

  change(reduced: boolean): void {
    this.matches = reduced;
    this.dispatchEvent(new Event('change'));
  }
}

function videos(): HTMLVideoElement[] {
  return [...document.querySelectorAll('video')];
}

function videoFiles(): (string | null)[] {
  return videos().map((video) => video.getAttribute('src'));
}

function setScheme(scheme: Scheme): void {
  document.documentElement.dataset.theme = scheme;
}

function mount({ reducedMotion = false, connection = {} } = {}): MotionPreference {
  const preference = new MotionPreference(reducedMotion);
  vi.stubGlobal('matchMedia', () => preference);
  vi.stubGlobal('navigator', { connection });
  mountHeroLoop(document);
  return preference;
}

function scrollTo(visible: boolean): void {
  ManualIntersectionObserver.latest?.show(visible);
}

function dispatchPointer(event: PointerEvent): void {
  document.querySelector('[data-hero-loop]')?.dispatchEvent(event);
}

function movePointer(pointerType: string): void {
  dispatchPointer(new PointerEvent('pointermove', { pointerType }));
}

function leavePointer(): void {
  dispatchPointer(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
}

describe('hero loop', () => {
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play');
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause');

  beforeEach(() => {
    play.mockReset().mockResolvedValue(undefined);
    pause.mockReset();
    ManualIntersectionObserver.latest = undefined;
    vi.stubGlobal('IntersectionObserver', ManualIntersectionObserver);
    vi.stubGlobal('requestAnimationFrame', vi.fn());
    vi.stubGlobal('MutationObserver', DisposableMutationObserver);
    vi.stubGlobal('requestIdleCallback', (task: () => void) => task());
    document.body.innerHTML = PICTURES;
    setScheme('dark');
  });

  afterEach(() => {
    DisposableMutationObserver.disposeAll();
    vi.unstubAllGlobals();
    delete document.documentElement.dataset.theme;
  });

  it('waits for the browser to be idle', () => {
    let runIdle: () => void = () => undefined;
    vi.stubGlobal('requestIdleCallback', (task: () => void) => (runIdle = task));
    mount();
    expect(ManualIntersectionObserver.latest).toBeUndefined();
    runIdle();
    scrollTo(true);
    expect(videos()).toHaveLength(1);
  });

  it('fetches no video before the loop is on screen', () => {
    mount();
    scrollTo(false);
    expect(videos()).toEqual([]);
  });

  it('plays a muted loop of the scheme in use', () => {
    mount();
    scrollTo(true);
    expect(videoFiles()).toEqual(['/hero/dark.mp4']);
    expect(videos()[0].muted).toBe(true);
    expect(videos()[0].loop).toBe(true);
    expect(play).toHaveBeenCalledOnce();
  });

  it('covers the poster only once the video plays', () => {
    mount();
    scrollTo(true);
    expect(videos()[0].classList).not.toContain('is-playing');
    videos()[0].dispatchEvent(new Event('playing'));
    expect(videos()[0].classList).toContain('is-playing');
  });

  it('pauses out of view and goes on with the same video', () => {
    mount();
    scrollTo(true);
    const [video] = videos();
    scrollTo(false);
    expect(pause).toHaveBeenCalledOnce();
    scrollTo(true);
    expect(videos()).toEqual([video]);
    expect(play).toHaveBeenCalledTimes(2);
  });

  it('swaps the video when the scheme changes', async () => {
    mount();
    scrollTo(true);
    setScheme('light');
    await vi.waitFor(() => expect(videoFiles()).toEqual(['/hero/light.mp4']));
  });

  it('hands the video to a mouse over the loop and plays on when it leaves', () => {
    mount();
    scrollTo(true);
    videos()[0].dispatchEvent(new Event('playing'));
    movePointer('mouse');
    expect(pause).toHaveBeenCalledOnce();
    scrollTo(true);
    expect(play).toHaveBeenCalledOnce();
    leavePointer();
    expect(play).toHaveBeenCalledTimes(2);
  });

  it('ignores the mouse until the video plays', () => {
    mount();
    scrollTo(true);
    movePointer('mouse');
    expect(pause).not.toHaveBeenCalled();
  });

  it.each(['touch', 'pen'])('ignores %s', (pointerType) => {
    mount();
    scrollTo(true);
    videos()[0].dispatchEvent(new Event('playing'));
    movePointer(pointerType);
    expect(pause).not.toHaveBeenCalled();
  });

  it('plays the new video when the scheme changes under the pointer', async () => {
    mount();
    scrollTo(true);
    videos()[0].dispatchEvent(new Event('playing'));
    movePointer('mouse');
    setScheme('light');
    await vi.waitFor(() => expect(videoFiles()).toEqual(['/hero/light.mp4']));
    expect(play).toHaveBeenCalledTimes(2);
  });

  it('shows no video to a reader who asked for less motion', () => {
    const preference = mount({ reducedMotion: true });
    scrollTo(true);
    expect(videos()).toEqual([]);
    preference.change(false);
    expect(videos()).toHaveLength(1);
    preference.change(true);
    expect(videos()).toEqual([]);
  });

  it('shows the stills and no video to a reader on data saver', () => {
    mount({ connection: { saveData: true } });
    expect(ManualIntersectionObserver.latest).toBeUndefined();
    expect(document.querySelectorAll('source')).toHaveLength(2);
    expect(document.querySelectorAll('source[media]')).toHaveLength(0);
  });
});
