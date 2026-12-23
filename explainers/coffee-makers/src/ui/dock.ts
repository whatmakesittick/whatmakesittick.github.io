import type { Choice, ViewToggle } from '@core/explainer';
import { LABELS_ICON } from '@core/ui/icons';
import { parseOption } from '@core/ui/parse';
import { viewToggle } from '@core/ui/viewToggles';
import { MACHINE_IDS } from '../ids';
import type { CoffeeStoreState } from '../state';

const CUTAWAY_ICON =
  '<path d="M12 3 20.5 7.5v9L12 21l-8.5-4.5v-9Z" /><path d="M3.5 7.5 12 12l8.5-4.5" /><path d="M12 12v9" /><path d="m15 9.5 5.5-2" />';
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

export const VIEW_TOGGLES: readonly ViewToggle[] = [
  viewToggle('cutaway', 'C', CUTAWAY_ICON),
  viewToggle('labels', 'L', LABELS_ICON),
];
