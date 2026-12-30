import { describe, expect, it } from 'vitest';
import type { ExplainerManifest, Tag } from '@core/manifest';
import type { CatalogueCard } from './catalogue';
import { cardGroups, filterByGroup, readTagQuery, toggleTag, usedGroups } from './tagFilter';

function entry(slug: string, tags: Tag[]): CatalogueCard {
  return {
    manifest: { slug, tags, topic: slug, cover: 'cover.webp', locales: ['en'] },
    published: '2026-03-10T09:00:00Z',
  };
}

const engine = entry('engine', ['engines', 'mechanics', 'vehicles']);
const glider = entry('glider', ['aircraft', 'flight', 'physics', 'weather']);
const helicopter = entry('helicopter', ['aircraft', 'flight', 'mechanics']);
const entries = [engine, glider, helicopter];

function slugs(list: readonly CatalogueCard[]): string[] {
  return list.map(({ manifest }) => manifest.slug);
}

const manifests = import.meta.glob<ExplainerManifest>('/explainers/*/explainer.json', {
  eager: true,
  import: 'default',
});

describe('cardGroups', () => {
  it('puts every explainer in at least one group', () => {
    const left = Object.values(manifests).filter(
      (manifest) => cardGroups({ manifest, published: '' }).length === 0,
    );
    expect(left.map(({ slug }) => slug)).toEqual([]);
  });

  it('joins close tags into one group and leaves physics out', () => {
    expect(cardGroups(glider)).toEqual(['flight', 'earth']);
    expect(cardGroups(engine)).toEqual(['vehicles', 'engines', 'mechanics']);
  });
});

describe('filterByGroup', () => {
  it('shows every explainer without a selection', () => {
    expect(slugs(filterByGroup(entries, undefined))).toEqual(['engine', 'glider', 'helicopter']);
  });

  it('keeps only the explainers of the selected group, in their order', () => {
    expect(slugs(filterByGroup(entries, 'flight'))).toEqual(['glider', 'helicopter']);
    expect(slugs(filterByGroup(entries, 'mechanics'))).toEqual(['engine', 'helicopter']);
    expect(slugs(filterByGroup(entries, 'space'))).toEqual([]);
  });
});

describe('usedGroups', () => {
  it('lists the groups at least one explainer belongs to, in their order', () => {
    expect(usedGroups([glider, engine])).toEqual([
      'flight',
      'vehicles',
      'engines',
      'mechanics',
      'earth',
    ]);
  });
});

describe('toggleTag', () => {
  it('selects a new tag and clears the one already selected', () => {
    expect(toggleTag(undefined, 'flight')).toBe('flight');
    expect(toggleTag('mechanics', 'flight')).toBe('flight');
    expect(toggleTag('flight', 'flight')).toBeUndefined();
    expect(toggleTag('flight', undefined)).toBeUndefined();
  });
});

describe('tag query', () => {
  const available = usedGroups(entries);

  it('reads a group the catalogue offers and ignores any other value', () => {
    expect(readTagQuery('?tag=flight', available)).toBe('flight');
    expect(readTagQuery('?lang=de&tag=mechanics', available)).toBe('mechanics');
    expect(readTagQuery('?tag=optics', available)).toBeUndefined();
    expect(readTagQuery('?tag=toys', available)).toBeUndefined();
    expect(readTagQuery('', available)).toBeUndefined();
  });

  it('opens an older link to a joined tag on its group', () => {
    expect(readTagQuery('?tag=aircraft', available)).toBe('flight');
    expect(readTagQuery('?tag=weather', available)).toBe('earth');
    expect(readTagQuery('?tag=physics', available)).toBeUndefined();
  });
});
