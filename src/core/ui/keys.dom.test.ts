import { afterEach, describe, expect, it, vi } from 'vitest';
import { setCharacterKeys } from './characterKeys';
import { mountShellKeys, pageKey, pressedKey } from './keys';

function press(key: string, code = '', init: KeyboardEventInit = {}): KeyboardEvent {
  return new KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true, ...init });
}

const shifted = { shiftKey: true };

describe('pressedKey', () => {
  it.each([
    ['English', press('l', 'KeyL'), 'l'],
    ['English with caps lock', press('L', 'KeyL'), 'l'],
    ['Ukrainian', press('д', 'KeyL'), 'l'],
    ['Ukrainian slash', press('.', 'Slash'), '/'],
    ['Ukrainian question mark', press('?', 'Digit7', shifted), '?'],
    ['Ukrainian bracket', press('х', 'BracketLeft'), '['],
    ['Ukrainian with Shift', press('Т', 'KeyN', shifted), 'shift+n'],
    ['French letter moved to another place', press('a', 'KeyQ'), 'a'],
    ['French digit without Shift', press('"', 'Digit3'), '3'],
    ['French digit with Shift', press('3', 'Digit3', shifted), '3'],
    ['German slash', press('/', 'Digit7', shifted), '/'],
    ['German question mark', press('?', 'Minus', shifted), '?'],
  ])('reads the key a %s keyboard means', (_, event, expected) => {
    expect(pressedKey(event)).toBe(expected);
  });

  it('keeps the names of the other keys and the symbols it does not know', () => {
    expect(pressedKey(press('ArrowLeft', 'ArrowLeft', shifted))).toBe('arrowleft');
    expect(pressedKey(press(' ', 'Space'))).toBe(' ');
    expect(pressedKey(press('!', 'Digit1', shifted))).toBe('!');
  });
});

describe('pageKey', () => {
  afterEach(() => setCharacterKeys(true));

  function keyFrom(markup: string, key: string): string | undefined {
    document.body.innerHTML = markup;
    let read: string | undefined;
    document.addEventListener('keydown', (event) => (read = pageKey(event)), { once: true });
    document.body.firstElementChild?.dispatchEvent(press(key));
    return read;
  }

  it('leaves a key to the element that uses it', () => {
    expect(keyFrom('<input type="search" />', 'l')).toBeUndefined();
    expect(keyFrom('<input type="range" />', 'ArrowLeft')).toBeUndefined();
    expect(keyFrom('<input type="range" />', 'l')).toBe('l');
    expect(keyFrom('<button></button>', ' ')).toBeUndefined();
    expect(keyFrom('<button></button>', 'ArrowLeft')).toBe('arrowleft');
  });

  it('leaves keys pressed with a modifier to the browser', () => {
    expect(pageKey(press('f', 'KeyF', { ctrlKey: true }))).toBeUndefined();
    expect(pageKey(press('f', 'KeyF', { metaKey: true }))).toBeUndefined();
  });

  it('gives only the other keys once the character keys are off', () => {
    setCharacterKeys(false);
    expect(['l', '3', '/', '?'].map((key) => pageKey(press(key)))).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    expect(pageKey(press('n', 'KeyN', shifted))).toBeUndefined();
    expect(pageKey(press(' '))).toBe(' ');
    expect(pageKey(press('ArrowUp'))).toBe('arrowup');
  });
});

describe('mountShellKeys', () => {
  it('consumes a key only when its handler had something to do', () => {
    const toggle = vi.fn(() => true);
    const unmount = mountShellKeys(document, { f: toggle, escape: () => false });
    const [letter, escape] = [press('F'), press('Escape')];
    document.dispatchEvent(letter);
    document.dispatchEvent(escape);
    expect([letter.defaultPrevented, escape.defaultPrevented]).toEqual([true, false]);
    unmount();
    document.dispatchEvent(press('f'));
    expect(toggle).toHaveBeenCalledOnce();
  });
});
