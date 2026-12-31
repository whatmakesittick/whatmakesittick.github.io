import { describe, expect, it } from 'vitest';
import { readSearchQuery, searchItems, searchTerms } from './search';
import type { SearchText } from './search';

const items: SearchText[] = [
  { name: 'How a humanoid robot works', details: 'It carries a spare part to a bench' },
  { name: 'How an engine works car engine', details: 'Strokes and valves' },
  { name: 'Як літає планер', details: 'Політ без двигуна' },
  { name: 'Cómo funciona un avión', details: '' },
];

function found(query: string): string[] {
  return searchItems(items, query, (item) => item).map(({ name }) => name);
}

describe('searchTerms', () => {
  it('splits the words and drops case and accents', () => {
    expect(searchTerms('  Avión  ROJO ')).toEqual(['avion', 'rojo']);
    expect(searchTerms('   ')).toEqual([]);
  });
});

describe('searchItems', () => {
  it('keeps everything in order without a query', () => {
    expect(searchItems(items, ' ', (item) => item)).toEqual(items);
  });

  it('puts a match in the name before one in the details', () => {
    expect(found('car')).toEqual(['How an engine works car engine', 'How a humanoid robot works']);
  });

  it('needs every word, in the name or the details', () => {
    expect(found('engine valves')).toEqual(['How an engine works car engine']);
    expect(found('engine bench')).toEqual([]);
  });

  it('ignores case and accents in any script', () => {
    expect(found('avion')).toEqual(['Cómo funciona un avión']);
    expect(found('ДВИГУН')).toEqual(['Як літає планер']);
  });
});

describe('readSearchQuery', () => {
  it('reads the trimmed query', () => {
    expect(readSearchQuery('?tag=flight&q=%20jet%20')).toBe('jet');
    expect(readSearchQuery('?tag=flight')).toBe('');
  });
});
