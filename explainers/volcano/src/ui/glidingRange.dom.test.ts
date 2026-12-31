import { afterEach, describe, expect, it } from 'vitest';
import { letThumbGlide } from './glidingRange';

function press(input: HTMLInputElement, type: 'keydown' | 'keyup'): void {
  input.dispatchEvent(new KeyboardEvent(type, { key: 'ArrowRight' }));
}

describe('a gliding thumb', () => {
  afterEach(() => document.body.replaceChildren());

  function mount() {
    document.body.innerHTML =
      '<input type="range" data-control="day" min="0" max="22" step="1" value="0" />';
    const input = document.querySelector('input');
    if (!input) throw new Error('No slider');
    return { input, release: letThumbGlide(document, 'day') };
  }

  it('stands between the steps while the clock moves it', () => {
    const { input } = mount();
    input.value = '7.4';
    expect(input.value).toBe('7.4');
  });

  it('goes by whole steps with the arrow keys and then glides again', () => {
    const { input } = mount();
    press(input, 'keydown');
    expect(input.step).toBe('1');
    input.dispatchEvent(new Event('input'));
    expect(input.step).toBe('any');
    press(input, 'keydown');
    press(input, 'keyup');
    expect(input.step).toBe('any');
  });

  it('leaves the slider as it was', () => {
    const { input, release } = mount();
    release();
    expect(input.step).toBe('1');
    input.dispatchEvent(new Event('input'));
    expect(input.step).toBe('1');
  });
});
