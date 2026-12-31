import type { Choice, ViewToggle } from '@core/explainer';
import { LABELS_ICON } from '@core/ui/icons';
import { parseOption } from '@core/ui/parse';
import { viewToggle } from '@core/ui/viewToggles';
import { LOOK_IDS } from '../ids';
import type { ViewId } from '../ids';
import type { VolcanoStoreState } from '../state';
import { CLOUD_ICON, GROUND_ICON } from './icons';

export const VOLCANO_CHOICES: readonly Choice<VolcanoStoreState>[] = [
  {
    id: 'look',
    labelKey: 'controls.look',
    options: LOOK_IDS.map((id) => ({ value: id, labelKey: `controls.lookOptions.${id}` })),
    select: ({ look }) => look,
    apply: (state, value) => state.setLook(parseOption(value, LOOK_IDS)),
  },
];

export const VIEW_TOGGLES: readonly ViewToggle<ViewId>[] = [
  viewToggle('ground', GROUND_ICON),
  viewToggle('cloud', CLOUD_ICON),
  viewToggle('labels', LABELS_ICON),
];
