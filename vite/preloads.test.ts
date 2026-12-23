import { describe, expect, it } from 'vitest';
import {
  engineFiles,
  fontFiles,
  injectEngineChunks,
  injectFontPreloads,
  injectModulePreloads,
  injectSpeculationRules,
  languageChunks,
  speculationRulesTag,
} from './preloads.ts';

const ROOT = '/repo';
const chunks = [
  { fileName: 'assets/uk-core.js', facadeModuleId: '/repo/src/core/locales/uk.json' },
  { fileName: 'assets/uk-engine.js', facadeModuleId: '/repo/explainers/engine/locales/uk.json' },
  { fileName: 'assets/uk-glider.js', facadeModuleId: '/repo/explainers/glider/locales/uk.json' },
  { fileName: 'assets/de-engine.js', facadeModuleId: '/repo/explainers/engine/locales/de.json' },
  { fileName: 'assets/uk-about.js', facadeModuleId: '/repo/src/site/about/locales/uk.json' },
  { fileName: 'assets/main.js', facadeModuleId: null },
];

describe('languageChunks', () => {
  it('finds the explainer and the core locale of a language page', () => {
    expect(languageChunks(ROOT, '/uk/engine/index.html', chunks)).toEqual([
      'assets/uk-engine.js',
      'assets/uk-core.js',
    ]);
  });

  it('finds the about and the core locale of an about language page', () => {
    expect(languageChunks(ROOT, '/uk/about/index.html', chunks)).toEqual([
      'assets/uk-about.js',
      'assets/uk-core.js',
    ]);
  });

  it('finds only the core locale of a catalogue language page', () => {
    expect(languageChunks(ROOT, '/uk/index.html', chunks)).toEqual(['assets/uk-core.js']);
  });

  it('finds nothing for an English page, whose copy ships with its script', () => {
    expect(languageChunks(ROOT, '/engine/index.html', chunks)).toEqual([]);
    expect(languageChunks(ROOT, '/index.html', chunks)).toEqual([]);
  });
});

const font = (name: string, hash: string) => ({
  fileName: `assets/${name}-${hash}.woff2`,
  names: [`${name}.woff2`],
});
const assets = [
  font('source-sans-3-latin-wght-normal', 'a1'),
  font('source-serif-4-latin-wght-normal', 'b2'),
  font('source-sans-3-cyrillic-wght-normal', 'c3'),
  font('source-serif-4-cyrillic-wght-normal', 'd4'),
  font('source-sans-3-greek-wght-normal', 'e5'),
  font('ibm-plex-mono-latin-400-normal', 'f6'),
  { fileName: 'embed/v1/fonts/source-sans-3-latin-wght-normal.woff2', names: [] },
  { fileName: 'assets/site-g7.css', names: ['site.css'] },
];
const LATIN_SANS = 'assets/source-sans-3-latin-wght-normal-a1.woff2';
const LATIN_SERIF = 'assets/source-serif-4-latin-wght-normal-b2.woff2';
const CYRILLIC_SANS = 'assets/source-sans-3-cyrillic-wght-normal-c3.woff2';
const CYRILLIC_SERIF = 'assets/source-serif-4-cyrillic-wght-normal-d4.woff2';

describe('fontFiles', () => {
  it('finds the latin text fonts of a page in any language', () => {
    expect(fontFiles('/engine/index.html', assets)).toEqual([LATIN_SANS, LATIN_SERIF]);
    expect(fontFiles('/index.html', assets)).toEqual([LATIN_SANS, LATIN_SERIF]);
    expect(fontFiles('/de/about/index.html', assets)).toEqual([LATIN_SANS, LATIN_SERIF]);
    expect(fontFiles('/zh/index.html', assets)).toEqual([LATIN_SANS, LATIN_SERIF]);
  });

  it('adds the cyrillic text fonts on a Ukrainian page', () => {
    expect(fontFiles('/uk/engine/index.html', assets)).toEqual([
      LATIN_SANS,
      LATIN_SERIF,
      CYRILLIC_SANS,
      CYRILLIC_SERIF,
    ]);
  });

  it('finds nothing when the build emitted no font', () => {
    expect(fontFiles('/index.html', [])).toEqual([]);
  });
});

const html = [
  '<head>',
  '    <title>Engine</title>',
  '    <script type="module" crossorigin src="/assets/main.js"></script>',
  '  </head>',
].join('\n');

describe('injectFontPreloads', () => {
  it('adds one font preload per file right before the first module script', () => {
    expect(injectFontPreloads(html, ['/assets/sans.woff2', '/assets/serif.woff2'])).toBe(
      [
        '<head>',
        '    <title>Engine</title>',
        '    <link rel="preload" as="font" type="font/woff2" crossorigin href="/assets/sans.woff2">',
        '    <link rel="preload" as="font" type="font/woff2" crossorigin href="/assets/serif.woff2">',
        '    <script type="module" crossorigin src="/assets/main.js"></script>',
        '  </head>',
      ].join('\n'),
    );
  });

  it('leaves a page without a module script alone', () => {
    const plain = '<head>\n    <title>Not found</title>\n  </head>';
    expect(injectFontPreloads(plain, ['/assets/sans.woff2'])).toBe(plain);
  });
});

describe('speculationRulesTag', () => {
  const SCRIPT = /^<script type="speculationrules">(.*)<\/script>$/;
  const rulesFor = (base: string) =>
    JSON.parse(SCRIPT.exec(speculationRulesTag(base))?.[1] ?? '') as object;

  it('prefetches a page of the site when the reader hovers or presses its link', () => {
    expect(rulesFor('/')).toEqual({
      prefetch: [
        {
          where: {
            and: [
              { href_matches: '/*' },
              { not: { href_matches: '/*.*' } },
              { not: { selector_matches: '[href^="#"]' } },
            ],
          },
          eagerness: 'moderate',
        },
      ],
    });
  });

  it('keeps the rules under the base path', () => {
    expect(speculationRulesTag('/site/')).toContain('"href_matches":"/site/*"');
    expect(speculationRulesTag('/site/')).toContain('"href_matches":"/site/*.*"');
  });
});

describe('injectSpeculationRules', () => {
  it('adds the rules right before the first module script', () => {
    expect(injectSpeculationRules(html, '/').split('\n')).toEqual([
      '<head>',
      '    <title>Engine</title>',
      `    ${speculationRulesTag('/')}`,
      '    <script type="module" crossorigin src="/assets/main.js"></script>',
      '  </head>',
    ]);
  });
});

describe('engineFiles', () => {
  const named = [
    { fileName: 'assets/scene-b2.js', name: 'scene' },
    { fileName: 'assets/three-a1.js', name: 'three' },
    { fileName: 'assets/main-c3.js', name: 'main' },
  ];

  it('finds the three.js chunk and the scene chunk for a catalogue page', () => {
    const engine = ['assets/three-a1.js', 'assets/scene-b2.js'];
    expect(engineFiles('/index.html', named)).toEqual(engine);
    expect(engineFiles('/uk/index.html', named)).toEqual(engine);
  });

  it('finds nothing for the other pages', () => {
    expect(engineFiles('/about/index.html', named)).toEqual([]);
    expect(engineFiles('/uk/engine/index.html', named)).toEqual([]);
    expect(engineFiles('/404.html', named)).toEqual([]);
  });
});

describe('injectEngineChunks', () => {
  it('names the chunks in one tag right before the first module script', () => {
    expect(injectEngineChunks(html, ['/assets/three-a1.js', '/assets/scene-b2.js'])).toBe(
      [
        '<head>',
        '    <title>Engine</title>',
        '    <meta name="engine-chunks" content="/assets/three-a1.js /assets/scene-b2.js">',
        '    <script type="module" crossorigin src="/assets/main.js"></script>',
        '  </head>',
      ].join('\n'),
    );
  });

  it('leaves the page alone without chunks', () => {
    expect(injectEngineChunks(html, [])).toBe(html);
  });
});

describe('injectModulePreloads', () => {
  it('adds one preload per file right before the first module script', () => {
    expect(injectModulePreloads(html, ['/assets/uk-engine.js', '/assets/uk-core.js'])).toBe(
      [
        '<head>',
        '    <title>Engine</title>',
        '    <link rel="modulepreload" crossorigin href="/assets/uk-engine.js">',
        '    <link rel="modulepreload" crossorigin href="/assets/uk-core.js">',
        '    <script type="module" crossorigin src="/assets/main.js"></script>',
        '  </head>',
      ].join('\n'),
    );
  });

  it('leaves the page alone without files', () => {
    expect(injectModulePreloads(html, [])).toBe(html);
  });
});
