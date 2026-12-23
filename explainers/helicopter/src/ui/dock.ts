import type { Choice, ViewToggle } from '@core/explainer';
import { LABELS_ICON } from '@core/ui/icons';
import { parseOption } from '@core/ui/parse';
import { viewToggle } from '@core/ui/viewToggles';
import { FLIGHT_MODES } from '../model';
import type { HelicopterStoreState } from '../state';
import { FLIGHT_MODE_KEYS } from './format';

const FLOW_ICON = '<path d="M3 4h18M8 8v11M5 16l3 3 3-3M16 8v11M13 16l3 3 3-3" />';

export const HELICOPTER_CHOICES: readonly Choice<HelicopterStoreState>[] = [
  {
    id: 'flight-mode',
    labelKey: 'controls.flightMode',
    shortcut: 'M',
    options: FLIGHT_MODES.map((mode) => ({ value: mode, labelKey: FLIGHT_MODE_KEYS[mode] })),
    select: (state) => state.flightMode,
    apply: (state, value) => state.setFlightMode(parseOption(value, FLIGHT_MODES)),
  },
];

export const VIEW_TOGGLES: readonly ViewToggle[] = [
  viewToggle('labels', 'L', LABELS_ICON),
  viewToggle('flow', 'F', FLOW_ICON),
];
