import { queryAll } from '@core/ui/dom';
import { pageKey } from '@core/ui/keys';
import type { Shortcut } from '@core/ui/shortcuts';
import { CARD_ITEM_SELECTOR } from './catalogueMarkup';

const CARD_SELECTOR = '.card';
const SHOWN_CARDS_SELECTOR = `${CARD_ITEM_SELECTOR}:not([hidden]) ${CARD_SELECTOR}`;

export const CARD_SHORTCUTS: readonly Shortcut[] = [
  { labelKey: 'keyboard.enterCards', keys: ['↓'] },
  { labelKey: 'keyboard.moveCards', keys: ['←', '→', '↑', '↓'] },
  { labelKey: 'keyboard.openCard', keys: ['Enter'] },
  { labelKey: 'catalogue.clearSearch', keys: ['Escape'] },
];

function columnCount(cards: readonly HTMLElement[]): number {
  const top = (card: HTMLElement) => card.getBoundingClientRect().top;
  const secondRow = cards.findIndex((card) => top(card) > top(cards[0]));
  return secondRow === -1 ? cards.length : secondRow;
}

function cardBelow(cards: readonly HTMLElement[], index: number): HTMLElement | undefined {
  const columns = columnCount(cards);
  const isLastRow = Math.floor(index / columns) === Math.floor((cards.length - 1) / columns);
  return isLastRow ? undefined : (cards[index + columns] ?? cards.at(-1));
}

export function mountCardKeys(container: HTMLElement, search: HTMLInputElement): void {
  const shownCards = () => queryAll(container, SHOWN_CARDS_SELECTOR);

  const neighbour = (card: HTMLElement, key: string | undefined): HTMLElement | undefined => {
    const cards = shownCards();
    const index = cards.indexOf(card);
    switch (key) {
      case 'arrowleft':
        return cards[index - 1];
      case 'arrowright':
        return cards[index + 1];
      case 'arrowdown':
        return cardBelow(cards, index);
      case 'arrowup':
        return cards[index - columnCount(cards)] ?? search;
      default:
        return undefined;
    }
  };

  const moveTo = (element: HTMLElement | undefined, event: KeyboardEvent) => {
    if (!element) return;
    event.preventDefault();
    element.focus();
  };

  container.addEventListener('keydown', (event) => {
    if (!(event.target instanceof HTMLElement) || !event.target.matches(CARD_SELECTOR)) return;
    moveTo(neighbour(event.target, pageKey(event)), event);
  });
  search.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' && !event.isComposing) moveTo(shownCards()[0], event);
  });
}
