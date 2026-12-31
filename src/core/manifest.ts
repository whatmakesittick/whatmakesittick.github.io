import type { LanguageCode } from './i18n/languages.ts';

export const TAGS = [
  'mechanics',
  'engines',
  'vehicles',
  'aircraft',
  'flight',
  'physics',
  'weather',
  'home',
  'tools',
  'weapons',
  'optics',
  'energy',
  'earth',
  'biology',
  'chemistry',
  'space',
  'computing',
  'sound',
] as const;

export type Tag = (typeof TAGS)[number];

export const TAG_GROUPS = {
  space: ['space'],
  flight: ['flight', 'aircraft'],
  vehicles: ['vehicles'],
  engines: ['engines'],
  mechanics: ['mechanics'],
  energy: ['energy'],
  earth: ['earth', 'weather'],
  biology: ['biology'],
  chemistry: ['chemistry'],
  home: ['home', 'tools'],
  computing: ['computing'],
  sound: ['sound'],
  weapons: ['weapons'],
} as const satisfies Record<string, readonly Tag[]>;

export type TagGroup = keyof typeof TAG_GROUPS;

export const TAG_GROUP_IDS = Object.keys(TAG_GROUPS) as TagGroup[];

export const CARD_CLIP_FILE = 'card.mp4';

export interface SocialImage {
  image: string;
  alt: string;
}

export interface ExplainerManifest {
  slug: string;
  tags: Tag[];
  topic: string;
  cover: string;
  entry: string;
  chapters: string;
  locales: LanguageCode[];
  social: SocialImage;
  formerSlugs?: string[];
}

export interface ExplainerMeta {
  title: string;
  eyebrow: string;
  tagline: string;
  description: string;
  summary: string;
  socialAlt?: string;
}

const SNIPPET_LIMIT = 155;
const SNIPPET_LIMITS: Partial<Record<LanguageCode, number>> = { zh: 80, ja: 100 };

export function descriptionLimit(code: LanguageCode): number {
  return SNIPPET_LIMITS[code] ?? SNIPPET_LIMIT;
}

export const META_KEYS: readonly (keyof ExplainerMeta)[] = [
  'title',
  'eyebrow',
  'tagline',
  'description',
  'summary',
];

export interface CatalogueEntry {
  manifest: ExplainerManifest;
  meta: Partial<Record<LanguageCode, ExplainerMeta>>;
  published: string;
}

export function compareNewestFirst(a: CatalogueEntry, b: CatalogueEntry): number {
  const age = Date.parse(b.published) - Date.parse(a.published);
  return age || a.manifest.slug.localeCompare(b.manifest.slug);
}
