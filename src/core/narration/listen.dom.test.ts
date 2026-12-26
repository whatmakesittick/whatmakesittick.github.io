import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Explainer, ExplainerStore, Playback } from '../explainer';
import { initI18n, setLanguage } from '../i18n';
import type { Sections } from '../ui/sections';
import type { StageExpansion } from '../ui/stageExpansion';
import { offerNarration } from './listen';
import { NARRATION_LOCALES } from './locales';

const PAGE = `
  <header class="masthead">
    <h1 data-i18n="meta.title">Title</h1>
    <p class="tagline" data-i18n="meta.tagline">Tag line.</p>
  </header>
  <main>
    <section class="chapter" data-preset="dish">
      <p class="chapter-index">01</p>
    </section>
    <section class="chapter" data-preset="low">
      <p class="chapter-index">02</p>
    </section>
  </main>
`;

const store = { getState: () => ({}) } as unknown as ExplainerStore<Playback>;
const explainer = { dock: { choices: [], toggles: [] } } as unknown as Explainer<Playback>;
const sections = { follow: vi.fn(), mark: vi.fn() } satisfies Sections;
const stage = { expanded: false, toggle: vi.fn(), collapse: vi.fn() } as unknown as StageExpansion;

let unmount: () => void = () => {};

function mount(seconds: Record<string, number>): void {
  unmount = offerNarration({ folder: '/thing/narration/', seconds }).mount({
    root: document,
    store,
    explainer,
    stage,
    sections,
  });
}

function listed(): string[] {
  return [...document.querySelectorAll<HTMLElement>('[data-listen]')].map(
    (button) => `${button.dataset.listen}: ${button.textContent}`,
  );
}

describe('the offer to listen', () => {
  beforeAll(() => initI18n(NARRATION_LOCALES));

  beforeEach(() => {
    document.body.innerHTML = PAGE;
  });

  afterEach(async () => {
    unmount();
    await setLanguage('en');
  });

  it('puts a button under the tagline with the length, and one in every chapter', () => {
    mount({ en: 781 });
    expect(listed()).toEqual(['intro: Listen · 13 min', 'dish: Listen', 'low: Listen']);
    expect(document.querySelector('.tagline + .listen + .listen-note')?.textContent).toBe(
      'AI voice',
    );
  });

  it('never promises less than a minute', () => {
    mount({ en: 12 });
    expect(listed()[0]).toBe('intro: Listen · 1 min');
  });

  it('offers nothing in a language without a recording', () => {
    mount({ uk: 800 });
    expect(listed()).toEqual([]);
    expect(document.querySelector('.listen-note')).toBeNull();
  });

  it('follows the language of the page', async () => {
    mount({ en: 781 });
    await setLanguage('uk');
    expect(listed()).toEqual([]);
    await setLanguage('en');
    expect(listed()).toHaveLength(3);
  });

  it('takes its buttons away when the page is unmounted', () => {
    mount({ en: 781 });
    unmount();
    expect(listed()).toEqual([]);
    expect(document.querySelector('.listen-note')).toBeNull();
  });
});
