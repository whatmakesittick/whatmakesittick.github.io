import { describe, expect, it } from 'vitest';
import { INLINE_STYLE_LIMIT, inlinableStyles, inlineStyles } from './inlineStyles.ts';

const SITE_STYLE = '.cards{display:grid}';
const SCENE_STYLE = '.stage{position:relative}';

describe('inlinableStyles', () => {
  const scripts = ['import"./shared.js";const deps=["assets/scene-b2.css"];'];

  it('keeps a small stylesheet that no script loads', () => {
    const styles = new Map([['assets/site-a1.css', SITE_STYLE]]);
    expect([...inlinableStyles(styles, scripts)]).toEqual([['assets/site-a1.css', SITE_STYLE]]);
  });

  it('drops a stylesheet a script loads, which would arrive a second time', () => {
    const styles = new Map([['assets/scene-b2.css', SCENE_STYLE]]);
    expect(inlinableStyles(styles, scripts).size).toBe(0);
  });

  it('drops a stylesheet over the limit', () => {
    const styles = new Map([['assets/shared-c3.css', 'a'.repeat(INLINE_STYLE_LIMIT + 1)]]);
    expect(inlinableStyles(styles, scripts).size).toBe(0);
  });

  it('drops a stylesheet with a url, which would resolve against the page', () => {
    const styles = new Map([['assets/site-a1.css', '.mark{background:url(./mark.svg)}']]);
    expect(inlinableStyles(styles, scripts).size).toBe(0);
  });

  it('drops a stylesheet that would close its style element', () => {
    const styles = new Map([['assets/site-a1.css', '.mark::after{content:"</style>"}']]);
    expect(inlinableStyles(styles, scripts).size).toBe(0);
  });
});

describe('inlineStyles', () => {
  const html = [
    '<head>',
    '    <link rel="stylesheet" crossorigin href="/assets/shared-c3.css">',
    '    <link rel="stylesheet" crossorigin href="/assets/site-a1.css">',
    '  </head>',
  ].join('\n');
  const styles = new Map([['/assets/site-a1.css', `${SITE_STYLE}\n`]]);

  it('puts a stylesheet in the place of its link and leaves the other links', () => {
    expect(inlineStyles(html, styles)).toBe(
      [
        '<head>',
        '    <link rel="stylesheet" crossorigin href="/assets/shared-c3.css">',
        `    <style>${SITE_STYLE}</style>`,
        '  </head>',
      ].join('\n'),
    );
  });

  it('writes a stylesheet with a dollar sign as it is', () => {
    const priced = new Map([['/assets/site-a1.css', '.price::before{content:"$&"}']]);
    expect(inlineStyles(html, priced)).toContain('<style>.price::before{content:"$&"}</style>');
  });

  it('leaves a page without the stylesheet alone', () => {
    expect(inlineStyles(html, new Map())).toBe(html);
  });
});
