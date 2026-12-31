import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Explainer, ExplainerStore } from '../explainer';
import { createKeyHandler, mountKeyboard } from './keyboard';

const explainer = {
  timeline: { phases: [], nudge: { fine: 1, coarse: 10 }, speed: { step: 1 } },
  dock: { toggles: [], choices: [] },
} as unknown as Explainer;

describe('key handler', () => {
  const playback = { step: vi.fn(), setSpeed: vi.fn(), speed: 2 };
  const playbackStore = { getState: () => playback } as unknown as ExplainerStore;

  function key(name: string, init: KeyboardEventInit = {}, target: Element = document.body) {
    const event = new KeyboardEvent('keydown', {
      key: name,
      bubbles: true,
      cancelable: true,
      ...init,
    });
    Object.defineProperty(event, 'target', { value: target });
    return event;
  }

  beforeEach(() => vi.clearAllMocks());

  it('moves the timeline with the arrows and consumes them', () => {
    const handle = createKeyHandler(playbackStore, explainer);
    const right = key('ArrowRight');
    expect(handle(right)).toBe(true);
    expect(right.defaultPrevented).toBe(true);
    expect(handle(key('ArrowLeft', { shiftKey: true }))).toBe(true);
    expect(handle(key('ArrowUp'))).toBe(true);
    expect(playback.step.mock.calls).toEqual([[1], [-10]]);
    expect(playback.setSpeed).toHaveBeenCalledWith(3);
  });

  it('jumps with the digits to the phases of the moment', () => {
    const jumpToPhase = vi.fn();
    const digitStore = { getState: () => ({ jumpToPhase }) } as unknown as ExplainerStore;
    const timeline = { ...explainer.timeline, phases: [{ id: 'in', jumpLabelKey: 'jump.in' }] };
    const changing = { ...explainer, timeline } as unknown as Explainer;
    const handle = createKeyHandler(digitStore, changing);
    expect(handle(key('1'))).toBe(true);
    expect(handle(key('2'))).toBe(false);
    timeline.phases = [{ id: 'launch', jumpLabelKey: 'jump.launch' }];
    expect(handle(key('1'))).toBe(true);
    expect(jumpToPhase.mock.calls).toEqual([['in'], ['launch']]);
  });

  it('runs the same button in every keyboard layout', () => {
    const toggleView = vi.fn();
    const labelsStore = { getState: () => ({ toggleView }) } as unknown as ExplainerStore;
    const toggles = [{ view: 'labels', shortcut: 'L' }];
    const labelled = { ...explainer, dock: { toggles, choices: [] } } as unknown as Explainer;
    const handle = createKeyHandler(labelsStore, labelled);
    expect(handle(key('l', { code: 'KeyL' }))).toBe(true);
    expect(handle(key('д', { code: 'KeyL' }))).toBe(true);
    expect(handle(key('L', { code: 'KeyL', shiftKey: true }))).toBe(false);
    expect(toggleView.mock.calls).toEqual([['labels'], ['labels']]);
  });

  it('runs the extra keys of an explainer', () => {
    const push = vi.fn();
    const shortcuts = [{ labelKey: 'lever', keys: { ']': push } }];
    const handle = createKeyHandler(playbackStore, { ...explainer, shortcuts });
    expect(handle(key(']'))).toBe(true);
    expect(push).toHaveBeenCalledOnce();
  });

  it('stops listening once unmounted', () => {
    const unmount = mountKeyboard(document, playbackStore, explainer);
    document.dispatchEvent(key('ArrowRight'));
    unmount();
    document.dispatchEvent(key('ArrowRight'));
    expect(playback.step).toHaveBeenCalledOnce();
  });

  it('leaves keys to a focused field, to modifiers and to unbound keys', () => {
    const handle = createKeyHandler(playbackStore, explainer);
    const inField = key('ArrowRight', {}, document.createElement('input'));
    expect(handle(inField)).toBe(false);
    expect(inField.defaultPrevented).toBe(false);
    expect(handle(key('ArrowRight', { metaKey: true }))).toBe(false);
    expect(handle(key('q'))).toBe(false);
    expect(playback.step).not.toHaveBeenCalled();
  });
});
