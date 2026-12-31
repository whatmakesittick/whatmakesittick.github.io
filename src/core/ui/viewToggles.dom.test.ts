import { describe, expect, it } from 'vitest';
import { LABELS_ICON } from './icons';
import { createViewToggles, viewToggle } from './viewToggles';

describe('view toggles', () => {
  it('derives the copy keys of a toggle from its view', () => {
    expect(viewToggle('labels', LABELS_ICON)).toEqual({
      view: 'labels',
      nameKey: 'controls.views.labels.name',
      shortKey: 'controls.views.labels.short',
      hintKey: 'controls.views.labels.hint',
      icon: LABELS_ICON,
    });
  });

  it('draws the icon and names the button', () => {
    const [button] = createViewToggles([viewToggle('labels', LABELS_ICON)]).children;
    expect(button.querySelectorAll('svg.icon > path, svg.icon > circle')).toHaveLength(2);
    expect(button.getAttribute('data-i18n-attr')).toBe(
      'aria-label:controls.views.labels.name;title:controls.views.labels.hint',
    );
  });

  it('announces the key of the labels toggle only', () => {
    const group = createViewToggles([
      viewToggle('labels', LABELS_ICON),
      viewToggle('cutaway', LABELS_ICON),
    ]);
    const keys = [...group.children].map((button) => button.getAttribute('aria-keyshortcuts'));
    expect(keys).toEqual(['L', null]);
  });
});
