import type { Choice, ViewToggle } from '@core/explainer';
import { LABELS_ICON } from '@core/ui/icons';
import { parseOption } from '@core/ui/parse';
import { viewToggle } from '@core/ui/viewToggles';
import { SIGHT_IDS } from '../ids';
import type { ViewId } from '../ids';
import type { EclipseStoreState } from '../state';
import { GLASSES_ICON, TRACK_ICON } from './icons';

export const ECLIPSE_CHOICES: readonly Choice<EclipseStoreState>[] = [
  {
    id: 'sight',
    labelKey: 'controls.sight',
    shortcut: 'V',
    options: SIGHT_IDS.map((id) => ({ value: id, labelKey: `controls.sightOptions.${id}` })),
    select: ({ sight }) => sight,
    apply: (state, value) => state.setSight(parseOption(value, SIGHT_IDS)),
  },
];

export const VIEW_TOGGLES: readonly ViewToggle<ViewId>[] = [
  viewToggle('track', 'T', TRACK_ICON),
  viewToggle('glasses', 'G', GLASSES_ICON),
  viewToggle('labels', 'L', LABELS_ICON),
];
