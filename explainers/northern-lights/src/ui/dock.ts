import type { Choice, ViewToggle } from '@core/explainer';
import { LABELS_ICON } from '@core/ui/icons';
import { parseOption } from '@core/ui/parse';
import { viewToggle } from '@core/ui/viewToggles';
import { SIGHT_IDS } from '../ids';
import type { ViewId } from '../ids';
import type { AuroraStoreState } from '../state';
import { LINES_ICON } from './icons';

export const AURORA_CHOICES: readonly Choice<AuroraStoreState>[] = [
  {
    id: 'sight',
    labelKey: 'controls.sight',
    options: SIGHT_IDS.map((id) => ({ value: id, labelKey: `controls.sightOptions.${id}` })),
    select: ({ sight }) => sight,
    apply: (state, value) => state.setSight(parseOption(value, SIGHT_IDS)),
  },
];

export const VIEW_TOGGLES: readonly ViewToggle<ViewId>[] = [
  viewToggle('lines', LINES_ICON),
  viewToggle('labels', LABELS_ICON),
];
