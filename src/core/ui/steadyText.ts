import { currentLanguage } from '../i18n';
import type { LanguageCode } from '../i18n/languages';
import { html, setText } from './dom';

const STEADY_CLASS = 'steady-text';
const CHAPTER_SELECTOR = '.chapter[data-preset]';
const NUMBERS = /\d+(?:[.,’\u00a0\u202f]\d+)*/g;
const DIGITS = /\d/g;
const WIDE_DIGIT = '0';

export type TextRehearsal = (preset?: string) => readonly string[];

function shapeOf(text: string): string {
  return text.replace(DIGITS, WIDE_DIGIT);
}

function patternOf(shape: string): string {
  return shape.replace(NUMBERS, WIDE_DIGIT);
}

function covers(reserved: string, shape: string): boolean {
  if (patternOf(reserved) !== patternOf(shape)) return false;
  const room = reserved.match(NUMBERS) ?? [];
  const numbers = shape.match(NUMBERS) ?? [];
  return numbers.every((number, index) => number.length <= (room[index]?.length ?? 0));
}

export function steadyText(element: HTMLElement, rehearse: TextRehearsal): (text: string) => void {
  const preset = element.closest<HTMLElement>(CHAPTER_SELECTOR)?.dataset.preset;
  const value = html('span');
  let reserved: string[] = [];
  let language: LanguageCode | undefined;

  const fits = (shape: string) => reserved.some((candidate) => covers(candidate, shape));

  const reserve = (texts: readonly string[]) => {
    const shapes = [...new Set(texts.map(shapeOf))].sort((a, b) => b.length - a.length);
    for (const shape of shapes) {
      if (fits(shape)) continue;
      reserved.push(shape);
      element.append(html('span', { 'aria-hidden': 'true', 'data-reserve': shape }));
    }
  };

  const startOver = () => {
    language = currentLanguage();
    reserved = [];
    element.replaceChildren(value);
    reserve(rehearse(preset));
  };

  element.classList.add(STEADY_CLASS);
  return (text) => {
    if (language !== currentLanguage()) startOver();
    if (!fits(shapeOf(text))) reserve([text, ...rehearse()]);
    setText(value, text);
  };
}
