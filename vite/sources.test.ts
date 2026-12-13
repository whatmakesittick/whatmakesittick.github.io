import { describe, expect, it } from 'vitest';
import { parseSources, renderSources } from './sources.ts';

const guideway = {
  title: 'Guideway & track data',
  publisher: 'Shanghai Maglev Transportation Development',
  url: 'https://www.smtdc.com/en/gycf3.html',
};
const motor = {
  title: 'Long stator linear motor',
  publisher: 'thyssenkrupp',
  url: 'https://www.thyssenkrupp.com/motor?part=1&view="side"',
};

describe('parseSources', () => {
  it('reads the title, the publisher and the link of every source', () => {
    expect(parseSources([guideway, { ...motor, note: 'ignored' }], 'maglev-train')).toEqual([
      guideway,
      motor,
    ]);
  });

  it.each([
    ['an empty list', [], 'must list at least one source'],
    ['a list that is no array', { sources: [guideway] }, 'must list at least one source'],
    ['a source that is no object', [guideway, 'thyssenkrupp'], 'source 2 is no object'],
    ['a missing publisher', [{ ...guideway, publisher: ' ' }], 'source 1 "publisher"'],
    ['a title that is no string', [{ ...guideway, title: 7 }], 'source 1 "title"'],
    ['a link that is no address', [{ ...guideway, url: 'smtdc.com' }], 'source 1 "url"'],
    ['a link that is no web page', [{ ...guideway, url: 'ftp://smtdc.com/a' }], 'source 1 "url"'],
    [
      'a link without encryption',
      [{ ...guideway, url: 'http://smtdc.com/a' }],
      'source 1 "url" must be an https',
    ],
    ['a repeated link', [guideway, motor, guideway], `lists "${guideway.url}" more than once`],
  ])('rejects %s', (_case, value, reason) => {
    expect(() => parseSources(value, 'maglev-train')).toThrow(
      `explainers/maglev-train/sources.json: ${reason}`,
    );
  });
});

describe('renderSources', () => {
  it('renders a titled list with one escaped link, its publisher and its host per source', () => {
    expect(renderSources([guideway, motor])).toBe(
      '<section class="sources" aria-labelledby="sources-title">' +
        '<h2 id="sources-title" class="sources-title" data-i18n="page.sources"></h2>' +
        '<ol class="sources-list">' +
        '<li class="source">' +
        '<a class="source-title" href="https://www.smtdc.com/en/gycf3.html">Guideway &amp; track data</a>' +
        '<span class="source-origin">Shanghai Maglev Transportation Development · smtdc.com</span>' +
        '</li>' +
        '<li class="source">' +
        '<a class="source-title" href="https://www.thyssenkrupp.com/motor?part=1&amp;view=&quot;side&quot;">Long stator linear motor</a>' +
        '<span class="source-origin">thyssenkrupp · thyssenkrupp.com</span>' +
        '</li>' +
        '</ol>' +
        '</section>',
    );
  });
});
