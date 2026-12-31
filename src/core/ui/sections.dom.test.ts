import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExplainerStore } from '../explainer';
import { chapterElement, mountSections } from './sections';

class FakeIntersectionObserver {
  static latest: FakeIntersectionObserver | undefined;
  private readonly callback: IntersectionObserverCallback;

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
    FakeIntersectionObserver.latest = this;
  }

  observe(): void {}

  disconnect(): void {}

  cross(target: Element): void {
    const entry = { isIntersecting: true, target } as IntersectionObserverEntry;
    this.callback([entry], this as unknown as IntersectionObserver);
  }
}

const PRESETS = ['intro', 'detail'];
const state = { preset: 'intro', applyPreset: vi.fn() };
const store = { getState: () => state } as unknown as ExplainerStore;

function chapter(preset: string): Element {
  const element = document.querySelector(`[data-preset="${preset}"]`);
  if (!element) throw new Error(`No chapter ${preset}`);
  return element;
}

function latestObserver(): FakeIntersectionObserver {
  const observer = FakeIntersectionObserver.latest;
  if (!observer) throw new Error('No observer');
  return observer;
}

describe('reading-line sections beside an expanded stage', () => {
  const listeners: ((expanded: boolean) => void)[] = [];
  const expansion = {
    expanded: false,
    onChange: (listener: (expanded: boolean) => void) => {
      listeners.push(listener);
      return () => {};
    },
  };

  const setExpanded = (expanded: boolean) => {
    expansion.expanded = expanded;
    listeners.forEach((listener) => listener(expanded));
  };

  beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    state.applyPreset.mockClear();
    listeners.length = 0;
    expansion.expanded = false;
    document.body.innerHTML = `
      <section data-stage></section>
      <section class="chapter" data-preset="intro"></section>
      <section class="chapter" data-preset="detail"></section>
    `;
    mountSections(document, store, PRESETS, expansion);
  });

  afterAll(() => vi.unstubAllGlobals());

  it('leaves the chapter alone while the stage is expanded', () => {
    setExpanded(true);
    latestObserver().cross(chapter('detail'));
    expect(state.applyPreset).not.toHaveBeenCalled();
  });

  it('measures the reading line again after the stage collapses', () => {
    const beforeExpanding = latestObserver();
    setExpanded(true);
    setExpanded(false);
    expect(latestObserver()).not.toBe(beforeExpanding);

    latestObserver().cross(chapter('detail'));
    expect(state.applyPreset).toHaveBeenCalledWith('detail');
  });
});

describe('steps between chapters', () => {
  const expansion = { expanded: false, onChange: () => () => {} };
  const scrolled = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    scrolled.mockClear();
    expansion.expanded = false;
    vi.stubGlobal('scrollY', 1);
    document.body.innerHTML = `
      <section data-stage></section>
      ${['intro', 'detail', 'end'].map((preset) => `<section class="chapter" data-preset="${preset}"></section>`).join('')}
    `;
    for (const element of document.querySelectorAll<HTMLElement>('.chapter')) {
      element.scrollIntoView = () => scrolled(element.dataset.preset);
    }
  });

  afterAll(() => vi.unstubAllGlobals());

  const mount = () => mountSections(document, store, ['intro', 'detail', 'end'], expansion);

  it('counts quick presses from the chapter it is scrolling to', () => {
    const steps = mount();
    expect([steps.next(), steps.next(), steps.next()]).toEqual([true, true, false]);
    expect(steps.previous()).toBe(true);
    expect(scrolled.mock.calls).toEqual([['detail'], ['end'], ['detail']]);
    expect(document.activeElement).toBe(chapter('detail'));
  });

  it('counts from the chapter on the reading line once the page is still', () => {
    vi.useFakeTimers();
    const steps = mount();
    steps.next();
    latestObserver().cross(chapter('end'));
    window.dispatchEvent(new Event('scroll'));
    vi.runAllTimers();
    vi.useRealTimers();
    expect(steps.next()).toBe(false);
    expect(steps.previous()).toBe(true);
    expect(scrolled.mock.calls).toEqual([['detail'], ['detail']]);
  });

  it('starts with the first chapter from the top of the page', () => {
    vi.stubGlobal('scrollY', 0);
    const steps = mount();
    expect(steps.previous()).toBe(false);
    expect(steps.next()).toBe(true);
    expect(scrolled.mock.calls).toEqual([['intro']]);
  });

  it('stays where it is while the stage is expanded', () => {
    expansion.expanded = true;
    expect(mount().next()).toBe(false);
    expect(scrolled).not.toHaveBeenCalled();
  });
});

describe('chapter lookup', () => {
  it('finds a chapter by its preset', () => {
    document.body.innerHTML = '<section class="chapter" data-preset="detail"></section>';
    expect(chapterElement(document, 'detail').dataset.preset).toBe('detail');
    expect(() => chapterElement(document, 'intro')).toThrow('.chapter[data-preset="intro"]');
  });
});
