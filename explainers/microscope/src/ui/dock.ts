import type { Choice, ViewToggle } from '@core/explainer';
import { LABELS_ICON } from '@core/ui/icons';
import { parseOption } from '@core/ui/parse';
import { viewToggle } from '@core/ui/viewToggles';
import { EYEPIECE_IDS, OBJECTIVE_IDS } from '../model';
import type { MicroscopeStoreState } from '../state';
import { EYEPIECE_KEYS, OBJECTIVE_KEYS } from './format';

const CUTAWAY_ICON =
  '<rect x="4" y="4" width="16" height="16" rx="3" /><path class="icon-fill" d="M12 4h5a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3h-5Z" />';

const RAYS_ICON = '<path d="M12 4v16" /><path d="M3 7l9 5 9-5M3 17l9-5 9 5" />';
export const MICROSCOPE_CHOICES: readonly Choice<MicroscopeStoreState>[] = [
  {
    id: 'objective',
    labelKey: 'controls.objective',
    shortcut: 'O',
    options: OBJECTIVE_IDS.map((id) => ({ value: id, labelKey: OBJECTIVE_KEYS[id] })),
    select: (state) => state.objective,
    apply: (state, value) => state.setObjective(parseOption(value, OBJECTIVE_IDS)),
  },
  {
    id: 'eyepiece',
    labelKey: 'controls.eyepiece',
    shortcut: 'E',
    options: EYEPIECE_IDS.map((id) => ({ value: id, labelKey: EYEPIECE_KEYS[id] })),
    select: (state) => state.eyepiece,
    apply: (state, value) => state.setEyepiece(parseOption(value, EYEPIECE_IDS)),
  },
];

export const VIEW_TOGGLES: readonly ViewToggle[] = [
  viewToggle('rays', 'Y', RAYS_ICON),
  viewToggle('cutaway', 'C', CUTAWAY_ICON),
  viewToggle('labels', 'L', LABELS_ICON),
];
