import { characterKeysOn } from './characterKeys';

export type ShellKeyHandler = () => boolean;
export type ShellKeys = Readonly<Record<string, ShellKeyHandler>>;

type KeyPress = Pick<KeyboardEvent, 'key' | 'code' | 'shiftKey'>;

const SPACE = ' ';
const SHIFT_PREFIX = 'shift+';
const LETTER = /^[a-z]$/;
const SITE_CHARACTER = /^[a-z\d/?[\]]$/;
const LETTER_CODE = /^Key([A-Z])$/;
const DIGIT_CODE = /^Digit(\d)$/;
const SYMBOL_CODES: Readonly<Record<string, string>> = {
  Slash: '/',
  BracketLeft: '[',
  BracketRight: ']',
};
const SHIFTED_SYMBOL_CODES: Readonly<Record<string, string>> = { Slash: '?' };

const TYPING_SELECTOR =
  'input:not([type="range"], [type="checkbox"]), textarea, select, [contenteditable]:not([contenteditable="false"])';
const SLIDER_SELECTOR = 'input[type="range"]';
const ACTIVATABLE_SELECTOR = 'button, a[href], summary, [role="button"]';
const ACTIVATION_KEYS = new Set([SPACE, 'Enter']);
const SLIDER_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);

function characterAt({ code, shiftKey }: KeyPress): string | undefined {
  const letter = LETTER_CODE.exec(code)?.[1].toLowerCase();
  if (letter) return letter;
  if (shiftKey) return SHIFTED_SYMBOL_CODES[code];
  return DIGIT_CODE.exec(code)?.[1] ?? SYMBOL_CODES[code];
}

export function pressedKey(press: KeyPress): string {
  const key = press.key.toLowerCase();
  if (key.length > 1 || key === SPACE) return key;
  const character = SITE_CHARACTER.test(key) ? key : (characterAt(press) ?? key);
  return press.shiftKey && LETTER.test(character) ? `${SHIFT_PREFIX}${character}` : character;
}

function isCharacterKey(key: string): boolean {
  return key.startsWith(SHIFT_PREFIX) || (key.length === 1 && key !== SPACE);
}

function isHandledByTarget({ key, target }: KeyboardEvent): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest(TYPING_SELECTOR)) return true;
  if (SLIDER_KEYS.has(key) && target.closest(SLIDER_SELECTOR)) return true;
  return ACTIVATION_KEYS.has(key) && target.closest(ACTIVATABLE_SELECTOR) !== null;
}

export function pageKey(event: KeyboardEvent): string | undefined {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return undefined;
  if (isHandledByTarget(event)) return undefined;
  const key = pressedKey(event);
  return isCharacterKey(key) && !characterKeysOn() ? undefined : key;
}

export function mountShellKeys(root: Document, keys: ShellKeys): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    const key = pageKey(event);
    if (key !== undefined && keys[key]?.()) event.preventDefault();
  };
  root.addEventListener('keydown', onKeyDown);
  return () => root.removeEventListener('keydown', onKeyDown);
}
