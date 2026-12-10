import type { Choice, ViewToggle } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import { MACHINE_IDS } from '../ids';
import type { CoffeeStoreState } from '../state';

const CUTAWAY_ICON =
  '<path d="M12 3 20.5 7.5v9L12 21l-8.5-4.5v-9Z" /><path d="M3.5 7.5 12 12l8.5-4.5" /><path d="M12 12v9" /><path d="m15 9.5 5.5-2" />';
const LABELS_ICON =
  '<path d="M3.5 11.5V4.5a1 1 0 0 1 1-1h7l9 9-8 8Z" /><circle cx="8" cy="8" r="1.6" />';

export const MACHINE_CHOICES: readonly Choice<CoffeeStoreState>[] = [
  {
    id: 'machine',
    labelKey: 'controls.machine',
    shortcut: 'M',
    options: MACHINE_IDS.map((id) => ({ value: id, labelKey: `controls.machineOptions.${id}` })),
    select: (state) => state.machine,
    apply: (state, value) => state.setMachine(parseOption(value, MACHINE_IDS)),
  },
];

function viewToggle(view: string, shortcut: string, icon: string): ViewToggle {
  return {
    view,
    shortcut,
    nameKey: `controls.views.${view}.name`,
    shortKey: `controls.views.${view}.short`,
    hintKey: `controls.views.${view}.hint`,
    icon,
  };
}

export const VIEW_TOGGLES: readonly ViewToggle[] = [
  viewToggle('cutaway', 'C', CUTAWAY_ICON),
  viewToggle('labels', 'L', LABELS_ICON),
];
