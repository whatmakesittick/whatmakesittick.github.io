import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { initI18n } from '../i18n';
import { SCHEME_STORAGE_KEY, THEME_COLOR } from '../scheme';
import { IN_PLACE, mountThemeToggle } from './themeToggle';
import type { ThemeToggleEnvironment } from './themeToggle';

const TOGGLE = '<button type="button" data-theme-toggle></button>';

function mountIn(theme: 'dark' | 'light', environment: ThemeToggleEnvironment): HTMLButtonElement {
  document.documentElement.dataset.theme = theme;
  document.body.innerHTML = TOGGLE;
  mountThemeToggle(document, environment);
  const button = document.querySelector<HTMLButtonElement>('[data-theme-toggle]');
  if (!button) throw new Error('no toggle');
  return button;
}

function mount(theme: 'dark' | 'light', storage: Storage = localStorage) {
  const apply = vi.fn();
  return { button: mountIn(theme, { storage: () => storage, apply }), apply };
}

describe('theme toggle', () => {
  beforeAll(async () => {
    await initI18n();
  });

  afterEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.theme;
  });

  it('offers the light theme on a dark page and stores it before applying it', () => {
    const { button, apply } = mount('dark');
    expect(button.getAttribute('aria-label')).toBe('Switch to the light theme');
    expect(button.title).toBe('Switch to the light theme');
    button.click();
    expect(localStorage.getItem(SCHEME_STORAGE_KEY)).toBe('light');
    expect(apply).toHaveBeenCalledExactlyOnceWith('light');
  });

  it('offers the dark theme on a light page and keeps the label translatable', () => {
    const { button, apply } = mount('light');
    expect(button.getAttribute('aria-label')).toBe('Switch to the dark theme');
    expect(button.dataset.i18nAttr).toBe('aria-label:header.themeDark;title:header.themeDark');
    button.click();
    expect(localStorage.getItem(SCHEME_STORAGE_KEY)).toBe('dark');
    expect(apply).toHaveBeenCalledExactlyOnceWith('dark');
  });

  it('applies nothing when the choice cannot be stored', () => {
    const blocked = {
      setItem: () => {
        throw new Error('blocked');
      },
    } as unknown as Storage;
    const { button, apply } = mount('dark', blocked);
    button.click();
    expect(apply).not.toHaveBeenCalled();
  });

  it('switches back and forth in place, with the theme colour of the browser', () => {
    document.head.innerHTML = '<meta name="theme-color" content="">';
    const themeColor = document.head.querySelector('meta');
    const button = mountIn('dark', IN_PLACE);
    button.click();
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(themeColor?.content).toBe(THEME_COLOR.light);
    expect(button.title).toBe('Switch to the dark theme');
    button.click();
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(themeColor?.content).toBe(THEME_COLOR.dark);
    expect(button.title).toBe('Switch to the light theme');
    expect(localStorage.getItem(SCHEME_STORAGE_KEY)).toBe('dark');
  });
});
