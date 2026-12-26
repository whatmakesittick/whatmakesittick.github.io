import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n, setLanguage, t } from '../i18n';
import { requireElement } from './dom';
import { steadyText } from './steadyText';

function element(): HTMLElement {
  return requireElement(document, '[data-readout]');
}

function reserved(): (string | undefined)[] {
  return Array.from(
    element().querySelectorAll<HTMLElement>('[data-reserve]'),
    ({ dataset }) => dataset.reserve,
  );
}

describe('steady text', () => {
  beforeAll(() =>
    initI18n({
      en: () => Promise.resolve({ stage: 'climb' }),
      de: () => Promise.resolve({ stage: 'Aufstieg' }),
    }),
  );

  beforeEach(async () => {
    document.body.innerHTML =
      '<section class="chapter" data-preset="life"><dd data-readout="stage">Launch</dd></section>';
    await setLanguage('en');
  });

  it('reads as the shown text alone', () => {
    const show = steadyText(element(), () => ['launch', 'a long way down']);
    show('launch');
    expect(element().textContent).toBe('launch');
  });

  it('keeps room for every text before it is shown', () => {
    const show = steadyText(element(), () => ['launch', 'climb', 'launch']);
    show('launch');
    expect(reserved()).toEqual(['launch', 'climb']);
  });

  it('keeps one room for numbers that differ only in their digits', () => {
    const show = steadyText(element(), () => ['7 km', '1,250 km', '480 km']);
    show('7 km');
    expect(reserved()).toEqual(['0,000 km']);
  });

  it('keeps both texts when each has the longer number in another place', () => {
    const show = steadyText(element(), () => ['0% lift, 100% float', '98% lift, 2% float']);
    show('0% lift, 100% float');
    expect(reserved()).toEqual(['0% lift, 000% float', '00% lift, 0% float']);
  });

  it('rehearses the chapter it stands in, and the current state for an unknown text', () => {
    const rehearse = vi.fn((preset?: string) => (preset ? ['launch'] : ['fall', 'burn-up']));
    const show = steadyText(element(), rehearse);
    show('launch');
    expect(rehearse.mock.calls).toEqual([['life']]);
    show('fall');
    expect(reserved()).toEqual(['launch', 'burn-up', 'fall']);
    show('burn-up');
    expect(rehearse).toHaveBeenCalledTimes(2);
  });

  it('starts over in a new language', async () => {
    const show = steadyText(element(), () => [t('stage')]);
    show(t('stage'));
    await setLanguage('de');
    show(t('stage'));
    expect(element().textContent).toBe('Aufstieg');
    expect(reserved()).toEqual(['Aufstieg']);
  });
});
