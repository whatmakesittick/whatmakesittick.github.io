import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Timeline } from '../explainer';
import { initI18n } from '../i18n';
import { characterKeysOn, setCharacterKeys } from './characterKeys';
import { requireElement } from './dom';
import { explainerShortcuts, modelShortcuts } from './pageShortcuts';
import { mountShortcuts } from './shortcuts';

const chapters = { next: vi.fn(() => true), previous: vi.fn(() => true) };
const timeline = {
  phases: [{ jumpLabelKey: 'a' }, { jumpLabelKey: 'b' }],
  phasesLabelKey: 'jump',
} as unknown as Timeline;

function press(key: string, init: KeyboardEventInit = {}, target: EventTarget = document.body) {
  target.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }),
  );
}

function panel(): HTMLDialogElement {
  return requireElement<HTMLDialogElement>(document, 'dialog');
}

function listedKeys(): string[] {
  return [...panel().querySelectorAll('dd')].map((keys) =>
    [...keys.querySelectorAll('kbd')].map((key) => key.textContent).join(' '),
  );
}

describe('keyboard shortcuts', () => {
  const assign = vi.fn();
  let unmount: () => void;

  beforeAll(() => initI18n());

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(window.location, 'assign').mockImplementation(assign);
    document.body.innerHTML = `
      <nav data-next-explainer="/heart/" data-previous-explainer="/piano/"></nav>
      <li data-shortcuts-entry hidden><button></button></li>
    `;
    unmount = mountShortcuts(
      document,
      explainerShortcuts(document, chapters),
      modelShortcuts(timeline),
    );
  });

  afterEach(() => {
    unmount();
    setCharacterKeys(true);
    vi.restoreAllMocks();
  });

  it('steps through the chapters and the explainers', () => {
    press('j');
    press('k');
    expect(chapters.next).toHaveBeenCalledOnce();
    expect(chapters.previous).toHaveBeenCalledOnce();
    press('N', { shiftKey: true });
    press('P', { shiftKey: true });
    expect(assign.mock.calls).toEqual([['/heart/'], ['/piano/']]);
  });

  it('shows the button in the footer', () => {
    expect(requireElement(document, '[data-shortcuts-entry]').hidden).toBe(false);
  });

  it('lists every key of the model and of the page', () => {
    press('?');
    expect(panel().open).toBe(true);
    expect(listedKeys()).toEqual([
      'Space',
      '← →',
      '↑ ↓',
      '1 2',
      'L',
      'R',
      'F',
      'J K',
      'Shift N Shift P',
      '?',
    ]);
  });

  it('keeps the page still while the list is open and closes it with the same key', () => {
    press('?');
    press('j', {}, requireElement(panel(), 'form'));
    expect(chapters.next).not.toHaveBeenCalled();
    press('?', {}, requireElement(panel(), 'form'));
    expect(panel().open).toBe(false);
  });

  it('turns the character keys off and on from the list', () => {
    requireElement(document, '[data-shortcuts-entry] button').click();
    const toggle = () => requireElement<HTMLInputElement>(panel(), '[role="switch"]');
    toggle().click();
    expect(characterKeysOn()).toBe(false);
    panel().close();
    press('j');
    press('?');
    expect(chapters.next).not.toHaveBeenCalled();
    expect(panel().open).toBe(false);
    requireElement(document, '[data-shortcuts-entry] button').click();
    expect(toggle().checked).toBe(false);
    toggle().click();
    expect(characterKeysOn()).toBe(true);
  });
});
