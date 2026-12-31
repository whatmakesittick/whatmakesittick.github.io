import { DEFAULT_LANGUAGE } from '../src/core/i18n/languages.ts';
import type { ExplainerManifest } from '../src/core/manifest.ts';
import { localizedMeta } from '../src/site/catalogue.ts';
import type { CardMetas, CatalogueCard } from '../src/site/catalogue.ts';
import { cardCover, explainerHref } from '../src/site/catalogueMarkup.ts';
import type { MarkupContext } from '../src/site/catalogueMarkup.ts';
import { element } from '../src/site/html.ts';
import type { Markup } from '../src/site/html.ts';

type PageContext = Pick<MarkupContext, 'code' | 'base'>;

export interface NearbyExplainers {
  more: readonly CatalogueCard[];
  next: CatalogueCard;
  previous: CatalogueCard;
}

const MORE_EXPLAINERS_COUNT = 3;
const DECORATIVE_ALT = '';

export function pickMoreExplainers(
  cards: readonly CatalogueCard[],
  { slug, tags }: Pick<ExplainerManifest, 'slug' | 'tags'>,
): CatalogueCard[] {
  const sharedTags = ({ manifest }: CatalogueCard) =>
    manifest.tags.filter((tag) => tags.includes(tag)).length;
  return cards
    .filter(({ manifest }) => manifest.slug !== slug)
    .toSorted((a, b) => sharedTags(b) - sharedTags(a))
    .slice(0, MORE_EXPLAINERS_COUNT);
}

export function nearbyExplainers(
  cards: readonly CatalogueCard[],
  manifest: Pick<ExplainerManifest, 'slug' | 'tags'>,
): NearbyExplainers {
  const index = cards.findIndex((card) => card.manifest.slug === manifest.slug);
  return {
    more: pickMoreExplainers(cards, manifest),
    next: cards[(index + 1) % cards.length],
    previous: cards[(index + cards.length - 1) % cards.length],
  };
}

function moreExplainer(
  card: CatalogueCard,
  metas: CardMetas,
  { code, base }: PageContext,
): Markup[] {
  const meta = localizedMeta(card, metas, code, DEFAULT_LANGUAGE);
  if (!meta) return [];
  const link = element('a', { class: 'more-explainer', href: explainerHref(card, code, base) }, [
    cardCover(card, {
      className: 'more-explainer-cover',
      alt: DECORATIVE_ALT,
      base,
      loading: 'lazy',
    }),
    element('span', { class: 'more-explainer-title' }, [meta.title]),
  ]);
  return [element('li', {}, [link])];
}

export function renderMoreExplainers(
  cards: readonly CatalogueCard[],
  metas: CardMetas,
  context: PageContext,
): string {
  return cards
    .flatMap((card) => moreExplainer(card, metas, context))
    .map(({ html }) => html)
    .join('\n');
}
