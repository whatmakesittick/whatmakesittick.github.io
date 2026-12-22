import type { Choice, ViewToggle } from '@core/explainer';
import { LABELS_ICON } from '@core/ui/icons';
import { parseOption } from '@core/ui/parse';
import { viewToggle } from '@core/ui/viewToggles';
import { ENGINE_LAYOUTS, ENGINE_TYPES } from '../model';
import type { EngineLayout } from '../model';
import type { EngineStoreState } from '../state';
import { ENGINE_TYPE_KEYS } from './format';

const CUTAWAY_ICON =
  '<rect x="4" y="4" width="16" height="16" rx="3" /><path class="icon-fill" d="M12 4h5a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3h-5Z" />';

const LAYOUT_KEYS: Record<EngineLayout, string> = {
  single: 'engine.layouts.single',
  inline4: 'engine.layouts.inline4',
};

export const ENGINE_CHOICES: readonly Choice<EngineStoreState>[] = [
  {
    id: 'engine-type',
    labelKey: 'controls.fuel',
    shortcut: 'E',
    options: ENGINE_TYPES.map((type) => ({ value: type, labelKey: ENGINE_TYPE_KEYS[type] })),
    select: (state) => state.engineType,
    apply: (state, value) => state.setEngineType(parseOption(value, ENGINE_TYPES)),
  },
  {
    id: 'layout',
    labelKey: 'controls.cylinders',
    shortcut: 'M',
    options: ENGINE_LAYOUTS.map((layout) => ({ value: layout, labelKey: LAYOUT_KEYS[layout] })),
    select: (state) => state.layout,
    apply: (state, value) => state.setLayout(parseOption(value, ENGINE_LAYOUTS)),
  },
];

export const VIEW_TOGGLES: readonly ViewToggle[] = [
  viewToggle('cutaway', 'C', CUTAWAY_ICON),
  viewToggle(
    'gas',
    'G',
    '<circle cx="8" cy="15" r="4" /><circle cx="15.5" cy="9" r="4.5" /><circle cx="17" cy="18" r="2" />',
  ),
  viewToggle('labels', 'L', LABELS_ICON),
  viewToggle('flow', 'F', '<path d="M4 8h13M14 5l3 3-3 3M20 16H7M10 13l-3 3 3 3" />'),
];
