import { t } from '../i18n';
import { formatAttributeKeys } from '../i18n/markup';
import { pinScheme } from '../pinScheme';
import { otherScheme, storeScheme } from '../scheme';
import type { Scheme } from '../scheme';
import { activeScheme } from '../theme';
import { queryAll } from './dom';

export interface ThemeToggleEnvironment {
  storage(): { setItem(key: string, value: string): void };
  apply(scheme: Scheme): void;
}

const TOGGLE_SELECTOR = '[data-theme-toggle]';
const LABELLED_ATTRIBUTES = ['aria-label', 'title'] as const;
const SWITCH_KEYS: Readonly<Record<Scheme, string>> = {
  light: 'header.themeLight',
  dark: 'header.themeDark',
};

const storage = () => window.localStorage;

const RELOAD: ThemeToggleEnvironment = {
  storage,
  apply: () => window.location.reload(),
};

export const IN_PLACE: ThemeToggleEnvironment = {
  storage,
  apply: (scheme) => pinScheme(document, scheme),
};

function label(button: HTMLButtonElement, key: string): void {
  button.dataset.i18nAttr = formatAttributeKeys(
    LABELLED_ATTRIBUTES.map((attribute) => [attribute, key] as const),
  );
  LABELLED_ATTRIBUTES.forEach((attribute) => button.setAttribute(attribute, t(key)));
}

export function mountThemeToggle(
  root: Document,
  environment: ThemeToggleEnvironment = RELOAD,
): void {
  const buttons = queryAll<HTMLButtonElement>(root, TOGGLE_SELECTOR);
  const offerNext = () => {
    const key = SWITCH_KEYS[otherScheme(activeScheme())];
    buttons.forEach((button) => label(button, key));
  };
  const switchScheme = () => {
    const next = otherScheme(activeScheme());
    if (!storeScheme(environment.storage, next)) return;
    environment.apply(next);
    offerNext();
  };
  buttons.forEach((button) => button.addEventListener('click', switchScheme));
  offerNext();
}
