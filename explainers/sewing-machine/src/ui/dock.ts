import type { Choice, ViewToggle } from '@core/explainer';
import { LABELS_ICON } from '@core/ui/icons';
import { parseOption } from '@core/ui/parse';
import { viewToggle } from '@core/ui/viewToggles';
import { TENSIONS } from '../model';
import type { SewingStoreState } from '../state';
import { TENSION_KEYS } from './format';
import {
  STITCH_LENGTH_CHOICES,
  STITCH_LENGTH_KEYS,
  STITCH_LENGTH_MM,
  nearestStitchLength,
} from './stitchLengths';

const CUTAWAY_ICON =
  '<rect x="4" y="4" width="16" height="16" rx="3" /><path class="icon-fill" d="M12 4h5a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3h-5Z" />';

export const SEWING_CHOICES: readonly Choice<SewingStoreState>[] = [
  {
    id: 'tension',
    labelKey: 'controls.tension',
    shortcut: 'T',
    options: TENSIONS.map((tension) => ({ value: tension, labelKey: TENSION_KEYS[tension] })),
    select: (state) => state.tension,
    apply: (state, value) => state.setTension(parseOption(value, TENSIONS)),
  },
  {
    id: 'stitch-length',
    labelKey: 'controls.stitchLength',
    shortcut: 'S',
    options: STITCH_LENGTH_CHOICES.map((choice) => ({
      value: choice,
      labelKey: STITCH_LENGTH_KEYS[choice],
    })),
    select: (state) => nearestStitchLength(state.stitchLength),
    apply: (state, value) =>
      state.setStitchLength(STITCH_LENGTH_MM[parseOption(value, STITCH_LENGTH_CHOICES)]),
  },
];

export const VIEW_TOGGLES: readonly ViewToggle[] = [
  viewToggle('labels', 'L', LABELS_ICON),
  viewToggle('cutaway', 'C', CUTAWAY_ICON),
];
