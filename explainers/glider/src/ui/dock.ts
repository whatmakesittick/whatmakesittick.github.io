import type { Choice, ViewToggle } from '@core/explainer';
import { LABELS_ICON } from '@core/ui/icons';
import { parseOption } from '@core/ui/parse';
import { viewToggle } from '@core/ui/viewToggles';
import { GLIDER_TYPES } from '../model';
import type { GliderStoreState } from '../state';
import { GLIDER_KEYS } from './format';

const FORCES_ICON = '<path d="M12 3v7M9 6l3-3 3 3M12 14v7M9 18l3 3 3-3M10 12H3M6 9l-3 3 3 3" />';
const AIR_ICON = '<path d="M3 8h10a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7" />';
export const GLIDER_CHOICES: readonly Choice<GliderStoreState>[] = [
  {
    id: 'glider',
    labelKey: 'controls.glider',
    shortcut: 'G',
    options: GLIDER_TYPES.map((type) => ({ value: type, labelKey: GLIDER_KEYS[type] })),
    select: (state) => state.glider,
    apply: (state, value) => state.setGlider(parseOption(value, GLIDER_TYPES)),
  },
];

export const VIEW_TOGGLES: readonly ViewToggle[] = [
  viewToggle('forces', 'F', FORCES_ICON),
  viewToggle('air', 'A', AIR_ICON),
  viewToggle('labels', 'L', LABELS_ICON),
];
