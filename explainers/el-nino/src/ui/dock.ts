import type { Choice, ViewToggle } from '@core/explainer';
import { LABELS_ICON } from '@core/ui/icons';
import { parseOption } from '@core/ui/parse';
import { viewToggle } from '@core/ui/viewToggles';
import { YEAR_IDS } from '../ids';
import type { ViewId } from '../ids';
import { shownYear } from '../state';
import type { ElNinoStoreState } from '../state';
import { CLOUDS_ICON, TEMPERATURE_ICON, TRUE_SHAPE_ICON, WIND_ICON } from './icons';

const NO_YEAR = '';

export const EL_NINO_CHOICES: readonly Choice<ElNinoStoreState>[] = [
  {
    id: 'year',
    labelKey: 'controls.year',
    shortcut: 'Y',
    options: YEAR_IDS.map((id) => ({ value: id, labelKey: `controls.yearOptions.${id}` })),
    select: (state) => shownYear(state) ?? NO_YEAR,
    apply: (state, value) => state.setYear(parseOption(value, YEAR_IDS)),
  },
];

export const VIEW_TOGGLES: readonly ViewToggle<ViewId>[] = [
  viewToggle('wind', 'W', WIND_ICON),
  viewToggle('clouds', 'C', CLOUDS_ICON),
  viewToggle('temperature', 'T', TEMPERATURE_ICON),
  viewToggle('trueShape', 'S', TRUE_SHAPE_ICON),
  viewToggle('labels', 'L', LABELS_ICON),
];
