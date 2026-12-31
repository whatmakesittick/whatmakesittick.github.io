import { t } from '../i18n';
import { characterKeysOn, setCharacterKeys } from './characterKeys';
import { html, queryAll, requireElement } from './dom';
import { mountShellKeys, pageKey } from './keys';
import type { ShellKeys } from './keys';

export interface Shortcut {
  labelKey: string;
  keys: readonly string[];
  run?(key: string): boolean;
}

export interface ShortcutGroup {
  titleKey: string;
  shortcuts: readonly Shortcut[];
}

const LIST_KEY = '?';
const ENTRY_SELECTOR = '[data-shortcuts-entry]';
const TITLE_ID = 'shortcuts-title';
const COMBINATION_SEPARATOR = '+';
const NAMED_KEYS: Readonly<Record<string, string>> = {
  Space: 'keyboard.keys.space',
  Shift: 'keyboard.keys.shift',
  Enter: 'keyboard.keys.enter',
  Escape: 'keyboard.keys.escape',
};

function keyName(key: string): string {
  return key in NAMED_KEYS ? t(NAMED_KEYS[key]) : key;
}

function combination(keys: string): HTMLElement {
  const parts = keys.split(COMBINATION_SEPARATOR).map((key) => html('kbd', {}, [keyName(key)]));
  return html('span', { class: 'shortcut-panel__keys' }, parts);
}

function shortcutRow({ labelKey, keys }: Shortcut): HTMLElement {
  return html('div', {}, [html('dt', {}, [t(labelKey)]), html('dd', {}, keys.map(combination))]);
}

function shortcutGroup({ titleKey, shortcuts }: ShortcutGroup): HTMLElement {
  return html('section', {}, [
    html('h3', {}, [t(titleKey)]),
    html('dl', {}, shortcuts.map(shortcutRow)),
  ]);
}

function characterKeysSwitch(): HTMLElement {
  const input = html('input', { type: 'checkbox', role: 'switch', checked: characterKeysOn() });
  input.addEventListener('change', () => setCharacterKeys(input.checked));
  return html('label', { class: 'shortcut-panel__switch' }, [
    input,
    html('span', {}, [
      t('keyboard.characterKeys'),
      html('small', {}, [t('keyboard.characterKeysHint')]),
    ]),
  ]);
}

function panelContent(groups: readonly ShortcutGroup[]): HTMLElement {
  const close = html(
    'button',
    { type: 'submit', class: 'shortcut-panel__close', autofocus: true },
    [t('keyboard.close')],
  );
  return html('form', { method: 'dialog', tabindex: -1 }, [
    html('header', {}, [html('h2', { id: TITLE_ID }, [t('keyboard.title')]), close]),
    html('div', { class: 'shortcut-panel__groups' }, groups.map(shortcutGroup)),
    characterKeysSwitch(),
  ]);
}

function createPanel(root: Document, groups: () => readonly ShortcutGroup[]): () => void {
  const dialog = html('dialog', { class: 'shortcut-panel', 'aria-labelledby': TITLE_ID });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (pageKey(event) !== LIST_KEY) return;
    event.preventDefault();
    dialog.close();
  });
  root.body.append(dialog);
  return () => {
    dialog.replaceChildren(panelContent(groups()));
    dialog.showModal();
  };
}

function shortcutKeys(shortcuts: readonly Shortcut[]): ShellKeys {
  return Object.fromEntries(
    shortcuts.flatMap(({ keys, run }) =>
      run ? keys.map((key) => [key.toLowerCase(), () => run(key)] as const) : [],
    ),
  );
}

export function mountShortcuts(
  root: Document,
  page: readonly Shortcut[],
  model?: () => readonly Shortcut[],
): () => void {
  const list: Shortcut = {
    labelKey: 'keyboard.list',
    keys: [LIST_KEY],
    run: () => {
      open();
      return true;
    },
  };
  const pageGroup = { titleKey: 'keyboard.groups.page', shortcuts: [...page, list] };
  const open = createPanel(root, () =>
    model ? [{ titleKey: 'keyboard.groups.model', shortcuts: model() }, pageGroup] : [pageGroup],
  );
  queryAll(root, ENTRY_SELECTOR).forEach((entry) => {
    entry.hidden = false;
    requireElement(entry, 'button').addEventListener('click', open);
  });
  return mountShellKeys(root, shortcutKeys(pageGroup.shortcuts));
}
