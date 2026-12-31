import { DEFAULT_LANGUAGE, currentLanguage, onLanguageChanged, t } from '@core/i18n';
import type { LanguageCode } from '@core/i18n';
import { TAG_GROUP_IDS } from '@core/manifest';
import { queryAll, requireElement, setText } from '@core/ui/dom';
import type { CardMetaLoader, CardMetas, CatalogueCard } from './catalogue';
import {
  CARD_ITEM_SELECTOR,
  CARD_TITLE_SELECTOR,
  CHIP_SELECTOR,
  COUNT_SELECTOR,
  EMPTY_SELECTOR,
  FILTER_SELECTOR,
  FOCUS_SEARCH_KEY,
  GRID_SELECTOR,
  PLACEHOLDER_SELECTOR,
  SEARCH_SELECTOR,
  renderCatalogueGrid,
} from './catalogueMarkup';
import { SEARCH_QUERY_KEY, readSearchQuery, searchItems } from './search';
import type { SearchText } from './search';
import { chipChoice, showSelection } from './tagChips';
import { TAG_QUERY_KEY, filterByGroup, readTagQuery, toggleTag, usedGroups } from './tagFilter';
import type { TagSelection } from './tagFilter';

const CATALOGUE_SELECTOR = '[data-catalogue]';
const STORE_DELAY = 300;
const FOUND_KEY = 'catalogue.found';
const SEARCHING_ATTRIBUTE = 'data-searching';
const CLEAR_SEARCH_KEY = 'Escape';
const TYPING_SELECTOR = 'input, textarea, select, [contenteditable]';

interface View {
  tag: TagSelection;
  query: string;
}

function renderedLanguage(container: HTMLElement): string | undefined {
  return container.querySelector<HTMLElement>(GRID_SELECTOR)?.dataset.language;
}

function render(
  container: HTMLElement,
  cards: readonly CatalogueCard[],
  metas: CardMetas,
  code: LanguageCode,
): void {
  const context = { code, base: import.meta.env.BASE_URL, translate: (key: string) => t(key) };
  container.innerHTML = renderCatalogueGrid(cards, metas, context);
}

async function loadMetas(load: CardMetaLoader, code: LanguageCode): Promise<CardMetas> {
  const [localized, fallback] = await Promise.all([load(code), load(DEFAULT_LANGUAGE)]);
  return { [DEFAULT_LANGUAGE]: fallback, [code]: localized };
}

function cardText(item: HTMLElement): SearchText {
  const title = item.querySelector(CARD_TITLE_SELECTOR)?.textContent ?? '';
  const { topic = '', eyebrow = '' } = item.dataset;
  return { name: `${title} ${topic} ${eyebrow}`, details: item.textContent ?? '' };
}

function searchInput(root: ParentNode): HTMLInputElement {
  return requireElement<HTMLInputElement>(root, `${SEARCH_SELECTOR} input`);
}

function showCounts(
  container: HTMLElement,
  cards: readonly CatalogueCard[],
  matched: readonly HTMLElement[],
): void {
  const slugs = new Set(matched.map((item) => item.dataset.slug));
  const left = cards.filter(({ manifest }) => slugs.has(manifest.slug));
  queryAll(container, `${FILTER_SELECTOR} ${CHIP_SELECTOR}`).forEach((chip) => {
    chip.dataset.count = String(filterByGroup(left, chipChoice(chip, TAG_GROUP_IDS)).length);
  });
}

function showCards(container: HTMLElement, cards: readonly CatalogueCard[], view: View): void {
  const order = new Map(cards.map(({ manifest }, index) => [manifest.slug, index]));
  const position = (item: HTMLElement) => order.get(item.dataset.slug ?? '') ?? order.size;
  const tagged = new Set(filterByGroup(cards, view.tag).map(({ manifest }) => manifest.slug));
  const items = queryAll(container, CARD_ITEM_SELECTOR).toSorted(
    (a, b) => position(a) - position(b),
  );
  const matched = searchItems(items, view.query, cardText);
  const found = matched.filter((item) => tagged.has(item.dataset.slug ?? ''));
  const shown = new Set(found);
  const rest = items.filter((item) => !shown.has(item));
  const placeholder = requireElement(container, PLACEHOLDER_SELECTOR);
  const everything = rest.length === 0;

  items.forEach((item) => (item.hidden = !shown.has(item)));
  placeholder.hidden = !everything;
  if (view.query) placeholder.before(...found, ...rest);
  else placeholder.before(...items);
  requireElement(container, EMPTY_SELECTOR).hidden = found.length > 0;
  const count = everything ? '' : t(FOUND_KEY, { number: found.length });
  setText(requireElement(container, COUNT_SELECTOR), count);
  showCounts(container, cards, matched);
}

function revealPressedChip(container: HTMLElement): void {
  const filter = container.querySelector<HTMLElement>(FILTER_SELECTOR);
  const chip = filter?.querySelector<HTMLElement>(`${CHIP_SELECTOR}[aria-pressed="true"]`);
  if (!filter || !chip) return;
  filter.scrollLeft = chip.offsetLeft - (filter.clientWidth - chip.offsetWidth) / 2;
}

function storeView({ tag, query }: View): void {
  const url = new URL(window.location.href);
  const parameters = { [TAG_QUERY_KEY]: tag, [SEARCH_QUERY_KEY]: query };
  for (const [key, value] of Object.entries(parameters)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
}

function revealStart(container: HTMLElement): void {
  const filter = container.querySelector(FILTER_SELECTOR) ?? container;
  if (filter.getBoundingClientRect().top >= 0) return;
  container.scrollIntoView({ block: 'start' });
  revealPressedChip(container);
}

function isTyping({ target, ctrlKey, metaKey, altKey }: KeyboardEvent): boolean {
  return (
    ctrlKey || metaKey || altKey || (target instanceof Element && target.matches(TYPING_SELECTOR))
  );
}

function clicked(event: Event, selector: string): HTMLElement | undefined {
  const target = event.target instanceof Element ? event.target : null;
  return target?.closest<HTMLElement>(selector) ?? undefined;
}

export async function mountCards(
  root: Document,
  cards: readonly CatalogueCard[],
  load: CardMetaLoader,
): Promise<void> {
  const container = requireElement(root, CATALOGUE_SELECTOR);
  const groups = usedGroups(cards);
  const { search } = window.location;
  let view: View = { tag: readTagQuery(search, groups), query: readSearchQuery(search) };

  const show = () => {
    showSelection(container, view.tag);
    showCards(container, cards, view);
    root.documentElement.toggleAttribute(SEARCHING_ATTRIBUTE, view.query !== '');
  };
  const fillSearch = () => (searchInput(root).value = view.query);
  let latestRequest = 0;
  const renderIn = async (code: LanguageCode) => {
    const request = ++latestRequest;
    const metas = await loadMetas(load, code);
    if (request !== latestRequest) return;
    render(container, cards, metas, code);
    fillSearch();
    show();
    revealPressedChip(container);
  };
  let pendingStore = 0;
  const change = (next: View, reveal = true) => {
    view = next;
    show();
    if (reveal) revealStart(container);
    window.clearTimeout(pendingStore);
  };

  const clearSearch = () => {
    change({ ...view, query: '' });
    fillSearch();
    storeView(view);
  };

  container.addEventListener('click', (event) => {
    const chip = clicked(event, CHIP_SELECTOR);
    const reset = clicked(event, `${EMPTY_SELECTOR} button`);
    if (!chip && !reset) return;
    change(
      chip
        ? { ...view, tag: toggleTag(view.tag, chipChoice(chip, groups)) }
        : { tag: undefined, query: '' },
      !chip?.closest(FILTER_SELECTOR),
    );
    fillSearch();
    storeView(view);
    if (reset) searchInput(root).focus();
  });
  const form = requireElement(root, SEARCH_SELECTOR);
  form.addEventListener('input', () => {
    change({ ...view, query: searchInput(root).value.trim() });
    pendingStore = window.setTimeout(() => storeView(view), STORE_DELAY);
  });
  root.addEventListener('keydown', (event) => {
    const input = searchInput(root);
    if (event.key === FOCUS_SEARCH_KEY && !isTyping(event)) {
      event.preventDefault();
      input.focus();
    }
    if (event.key === CLEAR_SEARCH_KEY && event.target === input && view.query) clearSearch();
  });
  form.addEventListener('reset', (event) => {
    event.preventDefault();
    clearSearch();
    searchInput(root).focus();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    searchInput(root).blur();
  });

  onLanguageChanged((code) => void renderIn(code));
  const needsRender = renderedLanguage(container) !== currentLanguage();
  if (needsRender) await renderIn(currentLanguage());
  else {
    fillSearch();
    show();
    revealPressedChip(container);
  }
  storeView(view);
}
