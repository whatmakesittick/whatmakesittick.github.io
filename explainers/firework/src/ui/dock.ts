import type { Choice, ViewToggle } from '@core/explainer';
import { LABELS_ICON } from '@core/ui/icons';
import { parseOption } from '@core/ui/parse';
import { viewToggle } from '@core/ui/viewToggles';
import { AIR_IDS, PACKING_IDS } from '../ids';
import type { ViewId } from '../ids';
import type { FireworkStoreState } from '../state';
import { CUT_ICON, TINT_ICON } from './icons';

export const FIREWORK_CHOICES: readonly Choice<FireworkStoreState>[] = [
  {
    id: 'packing',
    labelKey: 'controls.packing',
    shortcut: 'P',
    options: PACKING_IDS.map((id) => ({
      value: id,
      labelKey: `controls.packingOptions.${id}`,
    })),
    select: ({ packing }) => packing,
    apply: (state, value) => state.setPacking(parseOption(value, PACKING_IDS)),
  },
  {
    id: 'air',
    labelKey: 'controls.air',
    shortcut: 'A',
    options: AIR_IDS.map((id) => ({ value: id, labelKey: `controls.airOptions.${id}` })),
    select: ({ air }) => air,
    apply: (state, value) => state.setAir(parseOption(value, AIR_IDS)),
  },
];

export const VIEW_TOGGLES: readonly ViewToggle<ViewId>[] = [
  viewToggle('cut', 'O', CUT_ICON),
  viewToggle('tint', 'C', TINT_ICON),
  viewToggle('labels', 'L', LABELS_ICON),
];
