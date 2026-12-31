import { describe, expect, it } from 'vitest';
import type { Tag } from '../core/manifest.ts';
import type { CardMetas, CatalogueCard } from './catalogue.ts';
import { cardCover, explainerHref, renderCatalogueGrid } from './catalogueMarkup.ts';

function card(
  slug: string,
  tags: Tag[],
  locales: CatalogueCard['manifest']['locales'],
): CatalogueCard {
  return {
    manifest: { slug, tags, topic: `${slug} topic`, cover: 'cover.webp', locales },
    published: '2026-03-10T09:00:00Z',
  };
}

const cards = [
  card('watch', ['mechanics', 'tools'], ['en', 'uk']),
  card('glider', ['aircraft', 'flight'], ['en']),
  card('engine', ['engines', 'mechanics'], ['en', 'uk']),
  card('pump', ['home'], ['en', 'uk']),
  card('laser', ['optics', 'computing', 'physics'], ['en', 'uk']),
];
const names = ['watch', 'glider', 'engine', 'pump', 'laser'];
const text = { eyebrow: 'Opened up', summary: 'A "short" <look>' };
const metas: CardMetas = {
  en: Object.fromEntries(names.map((slug) => [slug, { ...text, title: `How a ${slug} works` }])),
  uk: Object.fromEntries(names.map((slug) => [slug, { ...text, title: `Як працює ${slug}` }])),
};
const context = { code: 'uk', base: '/', translate: (key: string) => `[${key}]` } as const;
const html = renderCatalogueGrid(cards, metas, context);

function covers(markup: string): string[] {
  return [...markup.matchAll(/<img [^>]*>/g)].map(([image]) => image);
}

describe('renderCatalogueGrid', () => {
  it('links every card to its page in the page language or in English', () => {
    const links = [...html.matchAll(/<a class="card" href="([^"]+)"/g)].map(([, href]) => href);
    expect(links).toEqual(['/uk/watch/', '/glider/', '/uk/engine/', '/uk/pump/', '/uk/laser/']);
  });

  it('writes the localized copy escaped', () => {
    expect(html).toContain('<h2 class="card-title">Як працює watch</h2>');
    expect(html).toContain('<span class="card-summary">A &quot;short&quot; &lt;look&gt;</span>');
  });

  it('sizes every cover and loads only the first row eagerly', () => {
    const images = covers(html);
    expect(images).toHaveLength(5);
    images.forEach((image) => expect(image).toContain('width="932" height="699" decoding="async"'));
    expect(images.slice(0, 4).every((image) => image.includes('fetchpriority="high"'))).toBe(true);
    expect(images[4]).toContain('loading="lazy"');
    expect(images[4]).not.toContain('fetchpriority');
  });

  it('offers every used tag group with everything shown', () => {
    const chips = [
      ...html
        .slice(0, html.indexOf('<ul'))
        .matchAll(/data-tag="([^"]*)" aria-pressed="(\w+)">([^<]+)</g),
    ].map(([, tag, pressed, label]) => `${tag}:${pressed}:${label}`);
    expect(chips).toEqual([
      ':true:[catalogue.allTags]',
      'flight:false:[catalogue.tags.flight]',
      'engines:false:[catalogue.tags.engines]',
      'mechanics:false:[catalogue.tags.mechanics]',
      'home:false:[catalogue.tags.home]',
      'computing:false:[catalogue.tags.computing]',
    ]);
  });

  it('counts the cards of every chip in the filter and none on a card', () => {
    const counts = [...html.matchAll(/data-count="(\d+)" data-tag="([^"]*)"/g)].map(
      ([, count, tag]) => `${tag}:${count}`,
    );
    expect(counts).toEqual([':5', 'flight:1', 'engines:1', 'mechanics:2', 'home:2', 'computing:1']);
  });

  it('carries the topic and the eyebrow of each card for the search', () => {
    expect(html).toContain('data-slug="watch" data-topic="watch topic" data-eyebrow="Opened up"');
  });

  it('hides the message for an empty result', () => {
    expect(html).toContain('<div class="catalogue-empty" hidden><p>[catalogue.noMatches]</p>');
  });

  it('marks the grid with its language and ends it with the placeholder', () => {
    expect(html).toContain('<ul class="cards" data-language="uk">');
    expect(html).toMatch(/<li class="card-placeholder">\[catalogue.moreSoon\]<\/li><\/ul>/);
  });
});

describe('explainerHref', () => {
  it('adds the base path', () => {
    expect(explainerHref(cards[0], 'uk', '/tick/')).toBe('/tick/uk/watch/');
    expect(explainerHref(cards[1], 'uk', '/tick/')).toBe('/tick/glider/');
  });
});

describe('cardCover', () => {
  it('points at the cover and the clip of the explainer', () => {
    const options = { className: 'card-cover', alt: 'Glider', base: '/', loading: 'lazy' } as const;
    expect(cardCover(cards[1], options).html).toBe(
      '<span class="card-cover" data-clip="glider/card.mp4">' +
        '<img src="/glider/cover.webp" alt="Glider" width="932" height="699" decoding="async" loading="lazy">' +
        '</span>',
    );
  });
});
