import { afterEach, describe, expect, it } from 'vitest';
import { WHOLE_STEPS, letThumbGlide } from './glidingRange';

function press(input: HTMLInputElement, type: 'keydown' | 'keyup'): void {
  input.dispatchEvent(new KeyboardEvent(type, { key: 'ArrowRight', bubbles: true }));
}

function touch(target: EventTarget, type: string): void {
  target.dispatchEvent(new Event(type, { bubbles: true }));
}

describe('a gliding thumb', () => {
  afterEach(() => document.body.replaceChildren());

  function mount(holds?: typeof WHOLE_STEPS) {
    document.body.innerHTML =
      '<input type="range" data-control="day" min="0" max="22" step="1" value="0" />';
    const input = document.querySelector('input');
    if (!input) throw new Error('No slider');
    return { input, release: letThumbGlide(document, 'day', holds) };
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
    press(input, 'keyup');
    expect(input.step).toBe('any');
  });

  it('glides again when the reader leaves the slider with the key still down', () => {
    const { input } = mount();
    press(input, 'keydown');
    touch(input, 'blur');
    expect(input.step).toBe('any');
    press(input, 'keydown');
    document.body.dispatchEvent(new KeyboardEvent('keyup', { key: 'Tab', bubbles: true }));
    expect(input.step).toBe('any');
  });

  it('is dragged from step to step only where that is asked for', () => {
    const free = mount();
    touch(free.input, 'pointerdown');
    expect(free.input.step).toBe('any');
    free.release();
    const { input } = mount(WHOLE_STEPS);
    touch(input, 'pointerdown');
    touch(input, 'input');
    expect(input.step).toBe('1');
    touch(document.body, 'pointerup');
    expect(input.step).toBe('any');
  });

  it('leaves the slider as it was', () => {
    const { input, release } = mount(WHOLE_STEPS);
    release();
    expect(input.step).toBe('1');
    touch(window, 'pointerup');
    expect(input.step).toBe('1');
  });
});
