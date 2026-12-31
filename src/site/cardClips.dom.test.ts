import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountCardClips } from './cardClips';

const REST_MS = 100;
const FADE_MS = 220;
const PAGE = `
  <main data-catalogue>
    <ul>
      <li class="card-item" data-slug="glider">
        <a class="card" href="/glider/"><span class="card-cover"></span><h2>Glider</h2></a>
        <button>Flight</button>
      </li>
      <li class="card-item" data-slug="engine">
        <a class="card" href="/engine/"><span class="card-cover"></span><h2>Engine</h2></a>
      </li>
    </ul>
  </main>`;

function find(selector: string): HTMLElement {
  const element = document.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`no ${selector}`);
  return element;
}

function clips(): HTMLVideoElement[] {
  return [...document.querySelectorAll('video')];
}

function clipFiles(): (string | null)[] {
  return clips().map((clip) => clip.getAttribute('src'));
}

function pointAt(selector: string, pointerType = 'mouse'): void {
  find(selector).dispatchEvent(new PointerEvent('pointerover', { pointerType, bubbles: true }));
}

function restOn(selector: string, pointerType?: string): void {
  pointAt(selector, pointerType);
  vi.advanceTimersByTime(REST_MS);
}

function mount({ reducedMotion = false, connection = {} } = {}): void {
  vi.stubGlobal('matchMedia', () => ({ matches: reducedMotion }));
  vi.stubGlobal('navigator', { connection });
  mountCardClips(document);
}

const GLIDER = '[data-slug="glider"] h2';
const ENGINE = '[data-slug="engine"] h2';

describe('card clips', () => {
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play');
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause');

  beforeEach(() => {
    vi.useFakeTimers();
    play.mockReset().mockResolvedValue(undefined);
    pause.mockReset();
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockReturnValue(undefined);
    document.body.innerHTML = PAGE;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('asks for no clip before the pointer rests on a card', () => {
    mount();
    expect(clips()).toEqual([]);
    pointAt(GLIDER);
    vi.advanceTimersByTime(REST_MS - 1);
    expect(clips()).toEqual([]);
  });

  it('plays a muted loop over the cover of the card', () => {
    mount();
    restOn(GLIDER);
    expect(clipFiles()).toEqual(['/glider/card.mp4']);
    const [clip] = clips();
    expect(clip.parentElement?.className).toBe('card-cover');
    expect(clip.muted).toBe(true);
    expect(clip.loop).toBe(true);
    expect(play).toHaveBeenCalledOnce();
  });

  it('covers the picture only once the clip plays', () => {
    mount();
    restOn(GLIDER);
    const [clip] = clips();
    expect(clip.classList).not.toContain('is-playing');
    clip.dispatchEvent(new Event('playing'));
    expect(clip.classList).toContain('is-playing');
  });

  it('keeps one clip while the pointer moves inside the card', () => {
    mount();
    restOn(GLIDER);
    restOn('[data-slug="glider"] .card-cover');
    expect(clips()).toHaveLength(1);
  });

  it('asks for nothing when the pointer only passes over a card', () => {
    mount();
    pointAt(GLIDER);
    pointAt('ul');
    vi.advanceTimersByTime(REST_MS);
    expect(clips()).toEqual([]);
  });

  it('swaps the clip when the pointer goes to another card', () => {
    mount();
    restOn(GLIDER);
    restOn(ENGINE);
    expect(pause).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(FADE_MS);
    expect(clipFiles()).toEqual(['/engine/card.mp4']);
  });

  it('fades the clip out and removes it when the pointer leaves the cards', () => {
    mount();
    restOn(GLIDER);
    const [clip] = clips();
    clip.dispatchEvent(new Event('playing'));
    find('main').dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
    expect(clip.classList).not.toContain('is-playing');
    vi.advanceTimersByTime(FADE_MS);
    expect(clips()).toEqual([]);
  });

  it('plays for a card that the keyboard reaches', () => {
    mount();
    const card = find('[data-slug="engine"] .card');
    vi.spyOn(card, 'matches').mockImplementation((selector) => selector === ':focus-visible');
    card.focus();
    vi.advanceTimersByTime(REST_MS);
    expect(clipFiles()).toEqual(['/engine/card.mp4']);
    card.blur();
    vi.advanceTimersByTime(FADE_MS);
    expect(clips()).toEqual([]);
  });

  it.each(['touch', 'pen'])('ignores %s', (pointerType) => {
    mount();
    restOn(GLIDER, pointerType);
    expect(clips()).toEqual([]);
  });

  it('plays nothing for a reader who asked for less motion', () => {
    mount({ reducedMotion: true });
    restOn(GLIDER);
    expect(clips()).toEqual([]);
  });

  it('plays nothing for a reader on data saver', () => {
    mount({ connection: { saveData: true } });
    restOn(GLIDER);
    expect(clips()).toEqual([]);
  });
});
