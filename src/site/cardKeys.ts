import { queryAll } from '@core/ui/dom';
import { pageKey } from '@core/ui/keys';
import type { Shortcut } from '@core/ui/shortcuts';
import { CARD_ITEM_SELECTOR } from './catalogueMarkup';

const CARD_SELECTOR = '.card';
const SHOWN_CARDS_SELECTOR = `${CARD_ITEM_SELECTOR}:not([hidden]) ${CARD_SELECTOR}`;

export function catalogueShortcuts(search: HTMLInputElement): Shortcut[] {
  return [
    {
      labelKey: 'catalogue.search',
      keys: ['/'],
      run: () => {
        search.focus();
        return true;
      },
    },
    { labelKey: 'keyboard.moveCards', keys: ['←', '→', '↑', '↓'] },
    { labelKey: 'keyboard.openCard', keys: ['Enter'] },
    { labelKey: 'catalogue.clearSearch', keys: ['Escape'] },
  ];
}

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

function firstInView(cards: readonly HTMLElement[]): HTMLElement | undefined {
  return cards.find((card) => card.getBoundingClientRect().top >= 0);
}

const STEPS: Readonly<
  Record<string, (cards: readonly HTMLElement[], index: number) => HTMLElement | undefined>
> = {
  arrowleft: (cards, index) => cards[index - 1],
  arrowright: (cards, index) => cards[index + 1],
  arrowup: (cards, index) => cards[index - columnCount(cards)],
  arrowdown: cardBelow,
};

export function mountCardKeys(
  root: Document,
  container: HTMLElement,
  search: HTMLInputElement,
): void {
  const shownCards = () => queryAll(container, SHOWN_CARDS_SELECTOR);

  const moveTo = (card: HTMLElement | undefined, event: KeyboardEvent) => {
    if (!card) return;
    event.preventDefault();
    card.focus();
  };

  root.addEventListener('keydown', (event) => {
    const step = STEPS[pageKey(event) ?? ''];
    if (!step || event.shiftKey) return;
    const cards = shownCards();
    const index = cards.findIndex((card) => card === root.activeElement);
    moveTo(index === -1 ? firstInView(cards) : step(cards, index), event);
  });
  search.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' && !event.isComposing) moveTo(shownCards()[0], event);
  });
}
