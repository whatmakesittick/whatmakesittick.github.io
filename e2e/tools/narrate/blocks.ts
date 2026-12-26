import { parse } from 'node-html-parser';
import type { HTMLElement } from 'node-html-parser';
import {
  INTRO_CHAPTER,
  INTRO_KEYS,
  NARRATED_BLOCKS,
  isNarrated,
} from '../../../src/core/narration/track.ts';

const CHAPTERS = 'section.chapter[data-preset]';
const KEY_ATTRIBUTES = ['data-i18n-html', 'data-i18n'] as const;
const PLACEHOLDER = /\{\{|\$t\(/;

export interface BlockText {
  key: string;
  text: string;
}

export interface ChapterText {
  id: string;
  blocks: BlockText[];
}

function lookup(dictionary: unknown, key: string): string {
  const value = key.split('.').reduce<unknown>((node, part) => {
    if (typeof node !== 'object' || node === null) return undefined;
    return (node as Record<string, unknown>)[part];
  }, dictionary);
  if (typeof value !== 'string') throw new Error(`no text for ${key}`);
  if (PLACEHOLDER.test(value)) throw new Error(`${key} holds a placeholder and cannot be narrated`);
  return value;
}

function keyOf(element: HTMLElement): string {
  const key = KEY_ATTRIBUTES.map((name) => element.getAttribute(name)).find(Boolean);
  if (!key) throw new Error('a narrated block has no translation key');
  return key;
}

function blockText(dictionary: unknown, key: string): BlockText {
  return { key, text: parse(lookup(dictionary, key)).text };
}

export function narratedChapters(chaptersHtml: string, dictionary: unknown): ChapterText[] {
  const chapters = parse(chaptersHtml)
    .querySelectorAll(CHAPTERS)
    .map((chapter) => ({
      id: chapter.getAttribute('data-preset') ?? '',
      blocks: chapter
        .querySelectorAll(NARRATED_BLOCKS)
        .filter((element) => isNarrated(element.classList.values()))
        .map((element) => blockText(dictionary, keyOf(element))),
    }));
  const intro = { id: INTRO_CHAPTER, blocks: INTRO_KEYS.map((key) => blockText(dictionary, key)) };
  return [intro, ...chapters];
}
