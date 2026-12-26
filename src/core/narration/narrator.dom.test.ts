import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Explainer, ExplainerStore, Playback } from '../explainer';
import { initI18n } from '../i18n';
import type { Sections } from '../ui/sections';
import type { StageExpansion } from '../ui/stageExpansion';
import { NARRATION_LOCALES } from './locales';
import { startNarration } from './narrator';
import type { NarrationSession } from './narrator';
import { digest } from './track';
import type { NarrationTrack } from './track';

const P1 = 'It is flat. Press 4 antennas now.';
const PAGE = `
  <header class="masthead">
    <h1 data-i18n="meta.title">Title</h1>
    <p class="tagline" data-i18n="meta.tagline">Tag line.</p>
  </header>
  <section data-stage><div data-dock><div class="dock-main"></div></div></section>
  <main>
    <section class="chapter" data-preset="dish">
      <p class="chapter-index">01</p>
      <h2 data-i18n="sections.dish.title">The dish</h2>
      <p data-i18n-html="sections.dish.p1">It is flat. Press <strong>4 antennas</strong> now.</p>
      <button class="chip" data-action="antennas" data-value="few">4 antennas</button>
    </section>
  </main>
`;
const TRACK: NarrationTrack = {
  voice: 'test',
  seconds: 20,
  chapters: [
    {
      id: 'intro',
      audio: 'en/intro.m4a',
      seconds: 5,
      blocks: [
        { key: 'meta.title', digest: digest('Title'), sentences: [[0, 5, 0.25, 1]] },
        { key: 'meta.tagline', digest: digest('Tag line.'), sentences: [[0, 9, 2, 4]] },
      ],
    },
    {
      id: 'dish',
      audio: 'en/dish.m4a',
      seconds: 15,
      blocks: [
        { key: 'sections.dish.title', digest: digest('The dish'), sentences: [[0, 8, 0.25, 1.5]] },
        {
          key: 'sections.dish.p1',
          digest: digest(P1),
          sentences: [
            [0, 11, 2, 4],
            [12, P1.length, 5, 9],
          ],
        },
      ],
    },
  ],
};

class FakeAudio extends EventTarget {
  src = '';
  currentTime = 0;
  paused = true;
  seeking = false;
  readyState = 4;
  playbackRate = 1;
  defaultPlaybackRate = 1;
  play = vi.fn(() => {
    this.paused = false;
    return Promise.resolve();
  });
  pause = vi.fn(() => {
    this.paused = true;
  });
}

const state = {
  preset: 'dish',
  playing: false,
  play: vi.fn(),
  pause: vi.fn(),
  applyPreset: vi.fn((id: string) => {
    state.preset = id;
  }),
};
const store = { getState: () => state } as unknown as ExplainerStore<Playback>;
const explainer = {
  dock: { choices: [], toggles: [] },
  narration: {
    cues: [{ in: 'sections.dish.p1', sentence: 1, steps: [{ press: 'antennas', value: 'few' }] }],
  },
} as unknown as Explainer<Playback>;
const sections = { follow: vi.fn(), mark: vi.fn() } satisfies Sections;
const stage = { expanded: false, onChange: () => () => {} } as unknown as StageExpansion;
const onEnd = vi.fn();

let audio: FakeAudio;
let session: NarrationSession;
let frames: FrameRequestCallback[] = [];

function frame(): void {
  const pending = frames;
  frames = [];
  pending.forEach((callback) => callback(0));
}

function hear(seconds: number): void {
  audio.currentTime = seconds;
  frame();
}

function start(from = 'intro'): void {
  audio = new FakeAudio();
  session = startNarration({
    root: document,
    store,
    explainer,
    stage,
    sections,
    audio: audio as unknown as HTMLAudioElement,
    track: TRACK,
    folder: '/thing/narration/',
    from,
    onEnd,
  });
}

function element(selector: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`No ${selector}`);
  return found;
}

describe('narration', () => {
  beforeAll(() => initI18n(NARRATION_LOCALES));

  beforeEach(() => {
    document.body.innerHTML = PAGE;
    frames = [];
    state.preset = 'dish';
    state.playing = false;
    vi.clearAllMocks();
    window.requestAnimationFrame = (callback) => frames.push(callback);
    window.cancelAnimationFrame = () => {
      frames = [];
    };
  });

  afterEach(() => session.stop());

  it('puts its bar into the dock and starts the first recording', () => {
    start();
    expect(element('[data-dock]').firstElementChild?.classList.contains('narration')).toBe(true);
    expect(document.documentElement.hasAttribute('data-narrating')).toBe(true);
    expect(audio.src).toBe('/thing/narration/en/intro.m4a');
    expect(audio.play).toHaveBeenCalled();
    expect(sections.follow).toHaveBeenLastCalledWith(false);
  });

  it('marks the block that the voice is reading and captions it', () => {
    start();
    hear(0.5);
    expect(element('h1').hasAttribute('data-narrated')).toBe(true);
    hear(2.5);
    expect(element('h1').hasAttribute('data-narrated')).toBe(false);
    expect(element('.tagline').hasAttribute('data-narrated')).toBe(true);
    expect(element('.narration-caption').textContent).toBe('Tag line.');
  });

  it('moves on to the next chapter when a recording ends and shows it on the model', () => {
    start();
    audio.dispatchEvent(new Event('ended'));
    expect(audio.src).toBe('/thing/narration/en/dish.m4a');
    expect(state.applyPreset).toHaveBeenCalledWith('dish');
    expect(sections.mark).toHaveBeenCalledWith('dish');
    expect(element('.narration-title').textContent).toBe('The dish');
    expect(element('.narration-index').textContent).toBe('01');
  });

  it('stops after the last chapter', () => {
    start('dish');
    audio.dispatchEvent(new Event('ended'));
    expect(onEnd).toHaveBeenCalledOnce();
    expect(document.querySelector('.narration')).toBeNull();
  });

  it('performs a cue when the voice reaches it', () => {
    const clicked = vi.fn();
    element('.chip').addEventListener('click', clicked);
    start('dish');
    hear(4.5);
    expect(clicked).not.toHaveBeenCalled();
    hear(5.1);
    expect(clicked).toHaveBeenCalledOnce();
    hear(5.4);
    expect(clicked).toHaveBeenCalledOnce();
  });

  it('keeps its hands off while the model shows another chapter', () => {
    const clicked = vi.fn();
    element('.chip').addEventListener('click', clicked);
    start('dish');
    state.preset = 'low';
    hear(5.1);
    expect(clicked).not.toHaveBeenCalled();
  });

  it('pauses the voice with the model and hands the scroll back meanwhile', () => {
    start('dish');
    state.playing = true;
    element('.narration-toggle').click();
    expect(audio.paused).toBe(true);
    expect(state.pause).toHaveBeenCalledOnce();
    expect(sections.follow).toHaveBeenLastCalledWith(true);
    expect(element('.narration').dataset.playing).toBe('false');

    element('.narration-toggle').click();
    expect(audio.paused).toBe(false);
    expect(state.play).toHaveBeenCalledOnce();
    expect(sections.follow).toHaveBeenLastCalledWith(false);
  });

  it('starts from the paragraph that the reader clicks', () => {
    start();
    element('[data-i18n-html="sections.dish.p1"]').click();
    expect(audio.src).toBe('/thing/narration/en/dish.m4a');
    audio.dispatchEvent(new Event('loadedmetadata'));
    expect(audio.currentTime).toBe(2);
  });

  it('leaves clicks on controls to the controls', () => {
    start();
    element('.chip').click();
    expect(audio.src).toBe('/thing/narration/en/intro.m4a');
  });

  it('jumps to another chapter on request', () => {
    start();
    session.goTo('dish');
    expect(audio.src).toBe('/thing/narration/en/dish.m4a');
    session.goTo('missing');
    expect(audio.src).toBe('/thing/narration/en/dish.m4a');
  });

  it('cleans up after itself', () => {
    start();
    hear(0.5);
    session.stop();
    expect(document.querySelector('.narration')).toBeNull();
    expect(document.documentElement.hasAttribute('data-narrating')).toBe(false);
    expect(element('h1').hasAttribute('data-narrated')).toBe(false);
    expect(audio.paused).toBe(true);
    expect(sections.follow).toHaveBeenLastCalledWith(true);
    expect(onEnd).toHaveBeenCalledOnce();
  });
});
