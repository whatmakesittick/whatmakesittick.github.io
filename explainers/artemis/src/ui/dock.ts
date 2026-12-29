import type { Choice, ViewToggle } from '@core/explainer';
import { LABELS_ICON } from '@core/ui/icons';
import { parseOption } from '@core/ui/parse';
import { viewToggle } from '@core/ui/viewToggles';
import { LOOK_IDS } from '../ids';
import type { ViewId } from '../ids';
import type { ArtemisStoreState } from '../state';
import { GONE_ICON, PATH_ICON } from './icons';

export const ARTEMIS_CHOICES: readonly Choice<ArtemisStoreState>[] = [
  {
    id: 'look',
    labelKey: 'controls.look',
    shortcut: 'C',
    options: LOOK_IDS.map((id) => ({ value: id, labelKey: `controls.lookOptions.${id}` })),
    select: ({ look }) => look,
    apply: (state, value) => state.setLook(parseOption(value, LOOK_IDS)),
  },
];

export const VIEW_TOGGLES: readonly ViewToggle<ViewId>[] = [
  viewToggle('path', 'P', PATH_ICON),
  viewToggle('gone', 'G', GONE_ICON),
  viewToggle('labels', 'L', LABELS_ICON),
];
