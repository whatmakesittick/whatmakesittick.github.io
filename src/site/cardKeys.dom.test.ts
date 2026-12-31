import { beforeEach, describe, expect, it, vi } from 'vitest';
import { queryAll, requireElement } from '@core/ui/dom';
import { mountCardKeys } from './cardKeys';

const COLUMNS = 3;
const ROW_HEIGHT = 100;

function focused(): string {
  return document.activeElement?.id ?? '';
}

function press(key: string, init: KeyboardEventInit = {}): void {
  document.activeElement?.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }),
  );
}

describe('card keys', () => {
  beforeEach(() => {
    const card = (id: number, hidden = '') =>
      `<li class="card-item" ${hidden}><a class="card" id="${id}" href="/${id}/"></a><button></button></li>`;
    document.body.innerHTML = `
      <input id="search" />
      <main>${card(1)}${card(0, 'hidden')}${[2, 3, 4, 5, 6, 7].map((id) => card(id)).join('')}</main>
    `;
    queryAll(document, '.card-item:not([hidden]) .card').forEach((shown, index) => {
      const top = Math.floor(index / COLUMNS) * ROW_HEIGHT;
      vi.spyOn(shown, 'getBoundingClientRect').mockReturnValue({ top } as DOMRect);
    });
    const search = requireElement<HTMLInputElement>(document, '#search');
    mountCardKeys(requireElement(document, 'main'), search);
    search.focus();
  });

  it('goes from the search into the cards and back', () => {
    press('ArrowDown');
    expect(focused()).toBe('1');
    press('ArrowUp');
    expect(focused()).toBe('search');
  });

  it('leaves the arrow to an open list of an input method', () => {
    press('ArrowDown', { isComposing: true });
    expect(focused()).toBe('search');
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
