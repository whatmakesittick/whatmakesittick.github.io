import { DEFAULT_LANGUAGE } from '../core/i18n/languages.ts';
import type { LanguageCode } from '../core/i18n/languages.ts';
import { languagePath } from '../core/i18n/paths.ts';
import type { TagGroup } from '../core/manifest.ts';
import { localizedMeta, pageLanguage } from './catalogue.ts';
import type { CardMeta, CardMetas, CatalogueCard } from './catalogue.ts';
import { element } from './html.ts';
import type { Markup } from './html.ts';
import { SEARCH_QUERY_KEY } from './search.ts';
import { cardGroups, filterByGroup, usedGroups } from './tagFilter.ts';
import type { TagSelection } from './tagFilter.ts';

export interface MarkupContext {
  code: LanguageCode;
  base: string;
  translate: (key: string) => string;
}

export type CoverLoading = 'eager' | 'lazy';

export const COVER_SIZE = { width: 932, height: 699 } as const;
export const ALL_TAGS_VALUE = '';

const TOOLBAR_CLASS = 'catalogue-toolbar';
const SEARCH_CLASS = 'catalogue-search';
const COUNT_CLASS = 'catalogue-count';
const EMPTY_CLASS = 'catalogue-empty';
const CHIP_CLASS = 'tag-chip';
const FILTER_CLASS = 'tag-filter';
const CARD_TAGS_CLASS = 'card-tags';
const CARD_ITEM_CLASS = 'card-item';
const GRID_CLASS = 'cards';

export const CHIP_SELECTOR = `.${CHIP_CLASS}`;
export const FILTER_SELECTOR = `.${FILTER_CLASS}`;
export const SEARCH_SELECTOR = `.${SEARCH_CLASS}`;
export const COUNT_SELECTOR = `.${COUNT_CLASS}`;
export const EMPTY_SELECTOR = `.${EMPTY_CLASS}`;
export const CARD_ITEM_SELECTOR = `.${CARD_ITEM_CLASS}`;
export const CARD_TITLE_SELECTOR = '.card-title';
export const PLACEHOLDER_SELECTOR = '.card-placeholder';
export const GRID_SELECTOR = `.${GRID_CLASS}`;

export const FOCUS_SEARCH_KEY = '/';

const CLEAR_SEARCH_KEY = 'catalogue.clearSearch';

const EAGER_COVERS = 4;
const ALL_TAGS_KEY = 'catalogue.allTags';
const FILTER_LABEL_KEY = 'catalogue.filterLabel';
const MORE_SOON_KEY = 'catalogue.moreSoon';
const SEARCH_KEY = 'catalogue.search';
const NO_MATCHES_KEY = 'catalogue.noMatches';
const SHOW_ALL_KEY = 'catalogue.showAll';
const COVER_LOADING: Record<CoverLoading, Record<string, string>> = {
  eager: { fetchpriority: 'high' },
  lazy: { loading: 'lazy' },
};

interface ListedCard {
  card: CatalogueCard;
  meta: CardMeta;
}

export function explainerHref(card: CatalogueCard, code: LanguageCode, base: string): string {
  const language = pageLanguage(card, code, DEFAULT_LANGUAGE);
  return `${base}${languagePath(language, card.manifest.slug)}`;
}

export function coverImage(
  card: CatalogueCard,
  alt: string,
  base: string,
  loading: CoverLoading,
): Markup {
  return element('img', {
    src: `${base}${card.manifest.slug}/${card.manifest.cover}`,
    alt,
    width: COVER_SIZE.width,
    height: COVER_SIZE.height,
    decoding: 'async',
    ...COVER_LOADING[loading],
  });
}

interface ChipState {
  pressed: boolean;
  count?: number;
}

function tagChip(
  choice: TagSelection,
  { pressed, count }: ChipState,
  { translate }: MarkupContext,
): Markup {
  const label =
    choice === undefined ? translate(ALL_TAGS_KEY) : translate(`catalogue.tags.${choice}`);
  const attributes = {
    type: 'button',
    class: CHIP_CLASS,
    'data-count': count,
    'data-tag': choice ?? ALL_TAGS_VALUE,
    'aria-pressed': String(pressed),
  };
  return element('button', attributes, [label]);
}

function searchBox({ translate }: MarkupContext): Markup {
  const label = translate(SEARCH_KEY);
  const icon = element('svg', { class: 'icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, [
    element('circle', { cx: 11, cy: 11, r: 6.5 }),
    element('path', { d: 'm16 16 4.5 4.5' }),
  ]);
  const input = element('input', {
    type: 'search',
    name: SEARCH_QUERY_KEY,
    placeholder: label,
    'aria-label': label,
    autocomplete: 'off',
    enterkeyhint: 'search',
  });
  const cross = element('svg', { class: 'icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, [
    element('path', { d: 'm7 7 10 10M17 7 7 17' }),
  ]);
  const clear = element('button', { type: 'reset', 'aria-label': translate(CLEAR_SEARCH_KEY) }, [
    cross,
  ]);
  const shortcut = element('kbd', { 'aria-hidden': 'true' }, [FOCUS_SEARCH_KEY]);
  return element('form', { class: SEARCH_CLASS, role: 'search' }, [icon, input, clear, shortcut]);
}

function noMatches({ translate }: MarkupContext): Markup {
  return element('div', { class: EMPTY_CLASS, hidden: true }, [
    element('p', {}, [translate(NO_MATCHES_KEY)]),
    element('button', { type: 'button' }, [translate(SHOW_ALL_KEY)]),
  ]);
}

function tagFilter(cards: readonly CatalogueCard[], context: MarkupContext): Markup {
  const chips = [undefined, ...usedGroups(cards)].map((choice) => {
    const count = filterByGroup(cards, choice).length;
    return tagChip(choice, { pressed: choice === undefined, count }, context);
  });
  const attributes = {
    class: FILTER_CLASS,
    role: 'group',
    'aria-label': context.translate(FILTER_LABEL_KEY),
  };
  return element('div', attributes, chips);
}

function cardTags(groups: readonly TagGroup[], context: MarkupContext): Markup {
  const items = groups.map((group) =>
    element('li', {}, [tagChip(group, { pressed: false }, context)]),
  );
  const attributes = { class: CARD_TAGS_CLASS, 'aria-label': context.translate(FILTER_LABEL_KEY) };
  return element('ul', attributes, items);
}

function cardLink(
  { card, meta }: ListedCard,
  loading: CoverLoading,
  context: MarkupContext,
): Markup {
  const href = explainerHref(card, context.code, context.base);
  return element('a', { class: 'card', href }, [
    element('span', { class: 'card-cover' }, [
      coverImage(card, meta.title, context.base, loading),
      element('span', { class: 'card-details' }, [
        element('span', { class: 'card-eyebrow' }, [meta.eyebrow]),
        element('span', { class: 'card-summary' }, [meta.summary]),
      ]),
    ]),
    element('h2', { class: 'card-title' }, [meta.title]),
  ]);
}

function cardItem(listed: ListedCard, index: number, context: MarkupContext): Markup {
  const { slug, topic } = listed.card.manifest;
  const link = cardLink(listed, index < EAGER_COVERS ? 'eager' : 'lazy', context);
  const tags = cardTags(cardGroups(listed.card), context);
  return element('li', { class: CARD_ITEM_CLASS, 'data-slug': slug, 'data-topic': topic }, [
    link,
    tags,
  ]);
}

function listedCards(
  cards: readonly CatalogueCard[],
  metas: CardMetas,
  code: LanguageCode,
): ListedCard[] {
  return cards.flatMap((card) => {
    const meta = localizedMeta(card, metas, code, DEFAULT_LANGUAGE);
    return meta ? [{ card, meta }] : [];
  });
}

export function renderCatalogueGrid(
  cards: readonly CatalogueCard[],
  metas: CardMetas,
  context: MarkupContext,
): string {
  const items = listedCards(cards, metas, context.code).map((listed, index) =>
    cardItem(listed, index, context),
  );
  const placeholder = element('li', { class: 'card-placeholder' }, [
    context.translate(MORE_SOON_KEY),
  ]);
  const grid = element('ul', { class: GRID_CLASS, 'data-language': context.code }, [
    ...items,
    placeholder,
  ]);
  const toolbar = element('div', { class: TOOLBAR_CLASS }, [
    searchBox(context),
    tagFilter(cards, context),
    element('output', { class: COUNT_CLASS }),
  ]);
  return [toolbar, grid, noMatches(context)].map(({ html }) => html).join('\n');
}
