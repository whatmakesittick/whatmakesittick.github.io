import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { queryAll, requireElement } from '@core/ui/dom';
import { mountShortcuts } from '@core/ui/shortcuts';
import { catalogueShortcuts, mountCardKeys } from './cardKeys';

const COLUMNS = 3;
const ROW_HEIGHT = 100;

function focused(): string {
  return document.activeElement?.id ?? '';
}

function press(key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  (document.activeElement ?? document.body).dispatchEvent(event);
  return event;
}

function focus(selector: string): void {
  requireElement(document, selector).focus();
}

describe('card keys', () => {
  let scrolled = 0;

  beforeAll(() => {
    const card = (id: number, hidden = '') =>
      `<li class="card-item" ${hidden}><a class="card" id="${id}" href="/${id}/"></a></li>`;
    document.body.innerHTML = `
      <input id="search" />
      <button id="chip"></button>
      <main>${card(1)}${card(0, 'hidden')}${[2, 3, 4, 5, 6, 7].map((id) => card(id)).join('')}</main>
    `;
    queryAll(document, '.card-item:not([hidden]) .card').forEach((shown, index) => {
      const top = Math.floor(index / COLUMNS) * ROW_HEIGHT;
      vi.spyOn(shown, 'getBoundingClientRect').mockImplementation(
        () => ({ top: top - scrolled }) as DOMRect,
      );
    });
    const search = requireElement<HTMLInputElement>(document, '#search');
    mountCardKeys(document, requireElement(document, 'main'), search);
    mountShortcuts(document, catalogueShortcuts(search));
  });

  beforeEach(() => {
    scrolled = 0;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });

  it.each(['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'])(
    'starts at the first card in view with %s',
    (key) => {
      scrolled = ROW_HEIGHT / 2;
      expect(press(key).defaultPrevented).toBe(true);
      expect(focused()).toBe('4');
    },
  );

  it('starts from a button too', () => {
    focus('#chip');
    press('ArrowDown');
    expect(focused()).toBe('1');
  });

  it('leaves the page to scroll past the last row and above the first', () => {
    scrolled = ROW_HEIGHT * COLUMNS;
    expect(press('ArrowDown').defaultPrevented).toBe(false);
    focus('main .card');
    expect(press('ArrowUp').defaultPrevented).toBe(false);
    expect(focused()).toBe('1');
  });

  it('goes to the search and from there into the cards', () => {
    press('/');
    press('ArrowRight');
    press('ArrowDown', { isComposing: true });
    expect(focused()).toBe('search');
    press('ArrowDown');
    expect(focused()).toBe('1');
  });

  it('leaves the arrows with Shift to the selection', () => {
    expect(press('ArrowDown', { shiftKey: true }).defaultPrevented).toBe(false);
  });

  it('moves over the shown cards row by row', () => {
    press('ArrowDown');
    press('ArrowRight');
    expect(focused()).toBe('2');
    press('ArrowDown');
    expect(focused()).toBe('5');
    press('ArrowDown');
    expect(focused()).toBe('7');
    press('ArrowDown');
    expect(focused()).toBe('7');
    press('ArrowUp');
    expect(focused()).toBe('4');
    press('ArrowLeft');
    expect(focused()).toBe('3');
  });
});
