import { describe, expect, it } from 'vitest';
import { narratedChapters } from './blocks.ts';

const CHAPTERS = `
  <section class="chapter" data-preset="dish">
    <p class="chapter-index">01</p>
    <h2 data-i18n="sections.dish.title">Title</h2>
    <p data-i18n-html="sections.dish.p1">Text</p>
    <div class="chip-row"><button data-i18n="controls.one">1</button></div>
    <p class="aside" data-i18n="chapters.dish.scale">Aside</p>
    <p data-i18n-html="sections.dish.p2">Text</p>
  </section>
  <section class="chapter" data-preset="low">
    <h2 data-i18n="sections.low.title">Title</h2>
  </section>
`;
const DICTIONARY = {
  meta: { title: 'How Starlink reaches you', tagline: 'You press send.' },
  controls: { one: '1 antenna' },
  chapters: { dish: { scale: 'Not to scale.' } },
  sections: {
    dish: {
      title: 'The dish',
      p1: 'The <strong>dish</strong> is flat &amp; light.',
      p2: 'It has no motors.',
    },
    low: { title: 'Why so low' },
  },
};

describe('narratedChapters', () => {
  const chapters = narratedChapters(CHAPTERS, DICTIONARY);

  it('starts with the title and the tagline of the page', () => {
    expect(chapters[0]).toEqual({
      id: 'intro',
      blocks: [
        { key: 'meta.title', text: 'How Starlink reaches you' },
        { key: 'meta.tagline', text: 'You press send.' },
      ],
    });
  });

  it('reads headings and paragraphs, not asides, numbers or buttons', () => {
    expect(chapters[1].id).toBe('dish');
    expect(chapters[1].blocks.map((block) => block.key)).toEqual([
      'sections.dish.title',
      'sections.dish.p1',
      'sections.dish.p2',
    ]);
    expect(chapters[2]).toEqual({
      id: 'low',
      blocks: [{ key: 'sections.low.title', text: 'Why so low' }],
    });
  });

  it('takes the text a reader sees, without tags', () => {
    expect(chapters[1].blocks[1].text).toBe('The dish is flat & light.');
  });

  it('refuses text that is filled in while the page runs', () => {
    const dictionary = { ...DICTIONARY, meta: { title: '{{name}} explained', tagline: 'x' } };
    expect(() => narratedChapters(CHAPTERS, dictionary)).toThrow('placeholder');
  });

  it('names the key that has no text', () => {
    const dictionary = { ...DICTIONARY, sections: { dish: DICTIONARY.sections.dish } };
    expect(() => narratedChapters(CHAPTERS, dictionary)).toThrow('sections.low.title');
  });
});
