import { describe, expect, it } from 'vitest';
import { JS_BUDGET_GZIP, checkSite, loadedScripts } from './siteCheck.ts';
import type { BuiltSite } from './siteCheck.ts';
import { parse } from 'node-html-parser';
import { LANGUAGE_CODES } from '../src/core/i18n/languages.ts';
import { renderEmbedCatalogue } from './embedCatalogue.ts';
import { renderRedirectStub } from './redirects.ts';
import { schemeTags } from './head.ts';
import type { EmbedCatalogueEntry } from './embedCatalogue.ts';

const SITE = 'https://whatmakesittick.github.io';
const EXPLAINERS = ['engine', 'glider'];
const ABOUT = 'about';
const LANGUAGES = ['en', 'uk'] as const;
const FONT_PRELOAD =
  '<link rel="preload" as="font" type="font/woff2" crossorigin href="/assets/sans.woff2">';
const rulesTag = (rules: string) => `<script type="speculationrules">${rules}</script>`;
const SPECULATION_RULES = rulesTag('{"prefetch":[{"where":{"href_matches":"/*"}}]}');
const engineTag = (hrefs: string) => `<meta name="engine-chunks" content="${hrefs}">`;
const ENGINE_CHUNKS = engineTag('/assets/three-x.js /assets/shared.js');
const COUNTER =
  '<script data-goatcounter="https://whatmakesittick.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>';

interface PageOptions {
  description?: string;
  alternates?: string[];
  stylesheet?: string;
  cards?: number;
  preload?: boolean;
  fontPreload?: string;
  speculationRules?: string;
  engineChunks?: string;
  feed?: boolean;
  counter?: boolean;
  scheme?: string;
  styleFirst?: boolean;
}

function pagePath(code: string, slug: string): string {
  return `${code === 'en' ? '' : `/${code}`}/${slug}${slug ? '/' : ''}`;
}

function pageHtml(code: string, slug: string, options: PageOptions = {}): string {
  const path = pagePath(code, slug);
  const alternates = options.alternates ?? [...LANGUAGES, 'x-default'];
  const links = alternates.map(
    (alt) =>
      `<link rel="alternate" hreflang="${alt}" href="${SITE}${pagePath(alt === 'x-default' ? 'en' : alt, slug)}">`,
  );
  const cards = Array.from(
    { length: options.cards ?? EXPLAINERS.length },
    (_, index) => `<a class="card" href="/${EXPLAINERS[index] ?? 'extra'}/">Card</a>`,
  );
  const body =
    slug === ABOUT
      ? '<main>About</main>'
      : slug
        ? `<div id="scene"><noscript><img class="stage-cover" src="/${slug}/cover.webp"></noscript></div>
       <a class="more-explainer" href="/other/">More</a>`
        : cards.join('');
  const preload =
    code !== 'en' && options.preload !== false
      ? '<link rel="modulepreload" href="/assets/uk.js">'
      : '';
  const feed =
    options.feed === false
      ? ''
      : `<link rel="alternate" type="application/rss+xml" href="${SITE}${pagePath(code, '')}feed.xml">`;
  const counter = options.counter === false ? '' : COUNTER;
  const scheme = options.scheme ?? schemeTags();
  const style = '<style>body{margin:0}</style>';
  return `<!doctype html><html lang="${code}"><head>
    ${options.styleFirst ? style : ''}
    ${scheme}
    ${options.styleFirst ? '' : style}
    <title>How it works · What makes it tick</title>
    <meta name="description" content="${options.description ?? 'A short look inside.'}">
    <link rel="canonical" href="${SITE}${path}">
    ${links.join('')}
    ${feed}
    ${counter}
    ${options.stylesheet ? `<link rel="stylesheet" href="${options.stylesheet}">` : ''}
    <script type="application/ld+json">{"@type":"WebPage"}</script>
    ${options.fontPreload ?? FONT_PRELOAD}
    ${options.speculationRules ?? SPECULATION_RULES}
    ${options.engineChunks ?? (slug ? '' : ENGINE_CHUNKS)}
    ${preload}
    <script type="module" src="/assets/${slug && slug !== ABOUT ? 'engine' : 'main'}.js"></script>
  </head><body><h1>Title</h1><select data-language-select><option value="${code}">${code}</option></select>${body}</body></html>`;
}

function feedXml(code: string, slugs: readonly string[]): string {
  return slugs
    .map((slug) => `<item><guid isPermaLink="true">${SITE}${pagePath(code, slug)}</guid></item>`)
    .join('');
}

function catalogueModule(slugs: readonly string[], aliases: Record<string, string> = {}): string {
  const explainers = slugs.map((slug) => ({ slug }) as EmbedCatalogueEntry);
  return renderEmbedCatalogue({ explainers, taglines: {}, aliases });
}

const CATALOGUES = LANGUAGE_CODES.map((code) => `/embed/v1/catalogue/${code}.js`);

function site(overrides: Partial<Record<string, PageOptions>> = {}): BuiltSite {
  const pages = LANGUAGES.flatMap((code) =>
    ['', ABOUT, ...EXPLAINERS].map((slug) => {
      const path = pagePath(code, slug);
      return { path, html: pageHtml(code, slug, overrides[path]) };
    }),
  );
  return {
    pages,
    scripts: new Map([
      ['/assets/main.js', 'import"./shared.js";'],
      ['/assets/engine.js', 'import"./shared.js";import{a}from"./three-x.js";'],
      ['/assets/shared.js', ''],
      ['/assets/three-x.js', ''],
      ['/assets/uk.js', ''],
      ['/embed/v1/engine.js', 'import"../../assets/embed.js";import"../../assets/three-x.js";'],
      ['/embed/v1/glider.js', 'import"../../assets/embed.js";'],
      ['/assets/embed.js', 'import"./shared.js";'],
      ...CATALOGUES.map((href) => [href, catalogueModule(EXPLAINERS)] as const),
    ]),
    gzipBytes: new Map([
      ['/assets/main.js', 8_000],
      ['/assets/engine.js', 40_000],
      ['/assets/shared.js', 25_000],
      ['/assets/three-x.js', 160_000],
      ['/assets/uk.js', 1_000],
      ['/embed/v1/engine.js', 1_000],
      ['/embed/v1/glider.js', 1_000],
      ['/assets/embed.js', 7_000],
      ...CATALOGUES.map((href) => [href, 4_000] as const),
    ]),
    feeds: new Map(LANGUAGES.map((code) => [code, feedXml(code, EXPLAINERS)])),
    sitemap: pages.map((page) => `<loc>${SITE}${page.path}</loc>`).join('\n'),
    robots: 'Sitemap: x',
    notFound: `<head>${schemeTags()}<meta name="robots" content="noindex"></head>`,
    favicon: new Uint8Array([0, 0, 1, 0, 2, 0]),
    embedManifest: JSON.stringify({ explainers: EXPLAINERS.map((slug) => ({ slug })) }),
  };
}

describe('checkSite', () => {
  it('accepts a site that follows every rule', () => {
    expect(checkSite(site())).toEqual([]);
  });

  it('rejects a description over the snippet limit', () => {
    const problems = checkSite(site({ '/engine/': { description: 'x'.repeat(156) } }));
    expect(problems).toEqual(['/engine/: description has 156 characters, limit 155']);
  });

  it('rejects hreflang links without x-default and external stylesheets', () => {
    const problems = checkSite(
      site({
        '/': { alternates: [...LANGUAGES], stylesheet: 'https://fonts.googleapis.com/css2' },
      }),
    );
    expect(problems).toEqual([
      '/: hreflang links lack x-default',
      '/: references fonts.googleapis.com',
      '/: loads an external stylesheet https://fonts.googleapis.com/css2',
    ]);
  });

  it('rejects a site page that loads three.js or a catalogue that misses a card', () => {
    const heavy = site({ '/': { cards: 1 } });
    const scripts = new Map(heavy.scripts);
    scripts.set('/assets/main.js', 'import"./three-x.js";');
    const problems = checkSite({ ...heavy, scripts });
    expect(problems).toEqual([
      `/: loads ${168_000} gzipped bytes of JavaScript, budget ${JS_BUDGET_GZIP.site}`,
      '/: loads the three.js chunk',
      '/: links 1 explainer cards instead of 2',
      `/about/: loads ${168_000} gzipped bytes of JavaScript, budget ${JS_BUDGET_GZIP.site}`,
      '/about/: loads the three.js chunk',
      `/uk/: loads ${169_000} gzipped bytes of JavaScript, budget ${JS_BUDGET_GZIP.site}`,
      '/uk/: loads the three.js chunk',
      `/uk/about/: loads ${169_000} gzipped bytes of JavaScript, budget ${JS_BUDGET_GZIP.site}`,
      '/uk/about/: loads the three.js chunk',
    ]);
  });

  it('rejects a translated page that preloads no language chunk', () => {
    expect(checkSite(site({ '/uk/engine/': { preload: false } }))).toEqual([
      '/uk/engine/: preloads no language chunk',
    ]);
  });

  it('rejects a page that preloads no font', () => {
    expect(checkSite(site({ '/engine/': { fontPreload: '' } }))).toEqual([
      '/engine/: preloads no font',
    ]);
  });

  it('rejects a font preload without crossorigin, which the browser would fetch twice', () => {
    const fontPreload = '<link rel="preload" as="font" href="/assets/sans.woff2">';
    expect(checkSite(site({ '/uk/': { fontPreload } }))).toEqual([
      '/uk/: preloads a font without crossorigin',
    ]);
  });

  it('rejects a page without speculation rules', () => {
    expect(checkSite(site({ '/engine/': { speculationRules: '' } }))).toEqual([
      '/engine/: 0 speculation rules blocks instead of 1',
    ]);
  });

  it('rejects speculation rules that do not parse', () => {
    expect(checkSite(site({ '/uk/': { speculationRules: rulesTag('{') } }))).toEqual([
      '/uk/: speculation rules do not parse',
    ]);
  });

  it('rejects speculation rules that prefetch no page', () => {
    const speculationRules = rulesTag('{"prefetch_with_subresources":[]}');
    expect(checkSite(site({ '/about/': { speculationRules } }))).toEqual([
      '/about/: speculation rules prefetch no page',
    ]);
  });

  it('rejects rules that prerender a page, which would start its scene and count a visit', () => {
    const speculationRules = rulesTag('{"prefetch":[],"prerender":[]}');
    expect(checkSite(site({ '/glider/': { speculationRules } }))).toEqual([
      '/glider/: speculation rules prerender a page',
    ]);
  });

  it('rejects a catalogue page that names no three.js chunk to fetch', () => {
    const pages = {
      '/': { engineChunks: '' },
      '/uk/': { engineChunks: engineTag('/assets/shared.js') },
    };
    expect(checkSite(site(pages))).toEqual([
      '/: names no three.js chunk to fetch',
      '/uk/: names no three.js chunk to fetch',
    ]);
  });

  it('rejects an engine chunk that the build did not write', () => {
    const engineChunks = engineTag('/assets/three-old.js /assets/shared.js');
    expect(checkSite(site({ '/': { engineChunks } }))).toEqual([
      '/: names an engine chunk that is not built: /assets/three-old.js',
    ]);
  });

  it('rejects engine chunks on a page that is not the catalogue', () => {
    expect(checkSite(site({ '/about/': { engineChunks: ENGINE_CHUNKS } }))).toEqual([
      '/about/: names engine chunks to fetch',
    ]);
  });

  it('rejects a page without the visit counter', () => {
    expect(checkSite(site({ '/about/': { counter: false } }))).toEqual([
      '/about/: 0 visit counter scripts instead of 1',
    ]);
  });

  it('rejects a page without its feed link and a feed that misses an explainer', () => {
    const broken = site({ '/uk/glider/': { feed: false } });
    const feeds = new Map(broken.feeds);
    feeds.set('uk', feedXml('uk', ['engine']));
    feeds.delete('en');
    expect(checkSite({ ...broken, feeds })).toEqual([
      '/uk/glider/: feed link is not https://whatmakesittick.github.io/uk/feed.xml',
      'the en feed is missing',
      'the uk feed does not list exactly the built explainers',
    ]);
  });

  it('rejects a page without the theme-color tags or the scheme script', () => {
    const [darkColor, lightColor, script] = schemeTags().split('\n');
    expect(
      checkSite(
        site({
          '/': { scheme: script },
          '/about/': { scheme: [lightColor, lightColor, script].join('') },
          '/engine/': { scheme: [darkColor, lightColor].join('') },
          '/glider/': { scheme: [darkColor, lightColor, script, script].join('') },
        }),
      ),
    ).toEqual([
      '/: theme-color tags are not one per scheme',
      '/about/: theme-color tags are not one per scheme',
      '/engine/: 0 scheme scripts instead of 1',
      '/glider/: 2 scheme scripts instead of 1',
    ]);
  });

  it('rejects a scheme script after the styles or before the theme-color tags', () => {
    const [darkColor, lightColor, script] = schemeTags().split('\n');
    expect(
      checkSite(
        site({
          '/': { styleFirst: true },
          '/engine/': { scheme: [darkColor, script, lightColor].join('') },
        }),
      ),
    ).toEqual([
      '/: scheme script runs after the styles',
      '/engine/: a theme-color tag follows the scheme script',
    ]);
  });

  it('rejects any other script on the 404 page', () => {
    const problems = checkSite({
      ...site(),
      notFound: `<head>${schemeTags()}<meta name="robots" content="noindex"><script src="x"></script></head>`,
    });
    expect(problems).toEqual(['404.html loads scripts']);
  });

  it('rejects a broken sitemap, a crawlable 404 and a fake favicon', () => {
    const broken = site();
    const problems = checkSite({
      ...broken,
      sitemap: '<loc>https://whatmakesittick.github.io/</loc>',
      notFound: '<script src="x"></script>',
      favicon: new Uint8Array([1, 2, 3, 4]),
    });
    expect(problems).toEqual([
      'sitemap.xml does not list exactly the built pages',
      '404.html is not noindex',
      '404.html loads scripts',
      '404.html: theme-color tags are not one per scheme',
      '404.html: 0 scheme scripts instead of 1',
      'favicon.ico is not an ico file',
    ]);
  });
});

describe('checkSite with a renamed explainer', () => {
  const aliases = { motor: 'engine' };

  function renamed(): BuiltSite {
    const built = site();
    const scripts = new Map(built.scripts);
    scripts.set('/embed/v1/motor.js', 'export * from "./engine.js";');
    for (const href of CATALOGUES) scripts.set(href, catalogueModule(EXPLAINERS, aliases));
    return {
      ...built,
      scripts,
      redirects: [
        { path: '/motor/', html: renderRedirectStub('en', 'engine') },
        { path: '/uk/motor/', html: renderRedirectStub('uk', 'engine') },
      ],
      embedManifest: JSON.stringify({
        explainers: EXPLAINERS.map((slug) => ({ slug })),
        aliases,
      }),
    };
  }

  it('accepts redirect stubs, an alias module and the aliases in every catalogue', () => {
    expect(checkSite(renamed())).toEqual([]);
  });

  it('rejects a stub that leads nowhere, is indexed or loads scripts', () => {
    const built = renamed();
    const broken = renderRedirectStub('uk', 'heart')
      .replace('content="noindex"', 'content="all"')
      .replace('</head>', '<script src="x.js"></script></head>');
    expect(
      checkSite({
        ...built,
        redirects: [built.redirects![0]!, { path: '/uk/motor/', html: broken }],
      }),
    ).toEqual([
      '/uk/motor/: redirects to /uk/heart/, which is not a built page',
      '/uk/motor/: is not noindex',
      '/uk/motor/: loads scripts',
    ]);
  });

  it('rejects a stub whose canonical is another page', () => {
    const built = renamed();
    const html = renderRedirectStub('en', 'engine').replace(
      'href="https://whatmakesittick.github.io/engine/"',
      'href="https://whatmakesittick.github.io/glider/"',
    );
    expect(checkSite({ ...built, redirects: [{ path: '/motor/', html }] })).toEqual([
      '/motor/: canonical is not https://whatmakesittick.github.io/engine/',
    ]);
  });

  it('rejects an alias without its module, its redirect or a built target', () => {
    const built = renamed();
    const scripts = new Map(built.scripts);
    scripts.delete('/embed/v1/motor.js');
    const wrong = { motor: 'engine', sailplane: 'heart' };
    for (const href of CATALOGUES) scripts.set(href, catalogueModule(EXPLAINERS, wrong));
    expect(
      checkSite({
        ...built,
        scripts,
        redirects: [],
        embedManifest: JSON.stringify({
          explainers: EXPLAINERS.map((slug) => ({ slug })),
          aliases: wrong,
        }),
      }),
    ).toEqual([
      '/embed/v1/motor.js is missing',
      '/motor/ does not redirect',
      'sailplane is an alias of heart, which is not built',
      '/embed/v1/sailplane.js is missing',
      '/sailplane/ does not redirect',
    ]);
  });

  it('rejects a catalogue whose aliases differ from the manifest', () => {
    const built = renamed();
    const scripts = new Map(built.scripts);
    scripts.set('/embed/v1/catalogue/de.js', catalogueModule(EXPLAINERS));
    expect(checkSite({ ...built, scripts })).toEqual([
      '/embed/v1/catalogue/de.js does not carry the aliases of the embed manifest',
    ]);
  });
});

describe('loadedScripts', () => {
  it('follows static imports from the module scripts and preloads', () => {
    const root = parse(pageHtml('uk', 'engine'));
    expect(loadedScripts(root, site().scripts)).toEqual([
      '/assets/engine.js',
      '/assets/uk.js',
      '/assets/shared.js',
      '/assets/three-x.js',
    ]);
  });

  it('rejects a missing or heavy embed module and a manifest that misses an explainer', () => {
    const built = site();
    const scripts = new Map(built.scripts);
    scripts.delete('/embed/v1/glider.js');
    const gzipBytes = new Map(built.gzipBytes);
    gzipBytes.set('/assets/embed.js', JS_BUDGET_GZIP.embed);
    expect(
      checkSite({
        ...built,
        scripts,
        gzipBytes,
        embedManifest: JSON.stringify({ explainers: [{ slug: 'engine' }] }),
      }),
    ).toEqual([
      `/embed/v1/engine.js loads ${JS_BUDGET_GZIP.embed + 186_000} gzipped bytes of JavaScript, budget ${JS_BUDGET_GZIP.embed}`,
      '/embed/v1/glider.js is missing',
      'the embed manifest does not list exactly the built explainers',
    ]);
  });

  it('rejects a catalogue module that is missing, broken, heavy or lists other explainers', () => {
    const built = site();
    const scripts = new Map(built.scripts);
    scripts.delete('/embed/v1/catalogue/uk.js');
    scripts.set('/embed/v1/catalogue/de.js', 'export default {');
    scripts.set('/embed/v1/catalogue/ja.js', catalogueModule(['engine']));
    const gzipBytes = new Map(built.gzipBytes);
    gzipBytes.set('/embed/v1/catalogue/fr.js', JS_BUDGET_GZIP.catalogue + 1);
    expect(checkSite({ ...built, scripts, gzipBytes })).toEqual([
      '/embed/v1/catalogue/uk.js is missing',
      '/embed/v1/catalogue/fr.js is 14001 gzipped bytes, budget 14000',
      '/embed/v1/catalogue/de.js does not parse',
      '/embed/v1/catalogue/ja.js does not list exactly the built explainers',
    ]);
  });
});
