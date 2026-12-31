import type { Choice, ExtraShortcut, ViewToggle } from '@core/explainer';
import { LABELS_ICON } from '@core/ui/icons';
import { parseOption } from '@core/ui/parse';
import { viewToggle } from '@core/ui/viewToggles';
import { CUTAWAY_IDS, STREAM_IDS } from '../ids';
import { LEVER_NUDGE } from '../state';
import type { EngineStoreState } from '../state';

const PERSON_ICON =
  '<circle cx="12" cy="5" r="2.2" /><path d="M12 8v7M8 10.5h8M12 15l-3 6M12 15l3 6" />';
const REVERSER_ICON =
  '<path d="M3 8h9a5 5 0 0 1 5 5v1" /><path d="M14 17l3 3 3-3" /><path d="M3 8l3-3M3 8l3 3" />';

export function applyCutaway(state: EngineStoreState, value: string): void {
  state.setCutaway(parseOption(value, CUTAWAY_IDS));
}

export function applyStreams(state: EngineStoreState, value: string): void {
  state.setStreams(parseOption(value, STREAM_IDS));
}

export const ENGINE_CHOICES: readonly Choice<EngineStoreState>[] = [
  {
    id: 'cutaway',
    labelKey: 'controls.cutaway',
    shortcut: 'C',
    options: CUTAWAY_IDS.map((id) => ({ value: id, labelKey: `controls.cutawayOptions.${id}` })),
    select: (state) => state.cutaway,
    apply: applyCutaway,
  },
  {
    id: 'streams',
    labelKey: 'controls.streams',
    shortcut: 'S',
    options: STREAM_IDS.map((id) => ({ value: id, labelKey: `controls.streamOptions.${id}` })),
    select: (state) => state.streams,
    apply: applyStreams,
  },
];

export const VIEW_TOGGLES: readonly ViewToggle[] = [
  viewToggle('labels', 'L', LABELS_ICON),
  viewToggle('person', 'P', PERSON_ICON),
  viewToggle('reverser', 'D', REVERSER_ICON),
];

export const ENGINE_SHORTCUTS: readonly ExtraShortcut<EngineStoreState>[] = [
  {
    labelKey: 'gauge.lever',
    keys: {
      '[': (state) => state.setThrust(state.thrust - LEVER_NUDGE),
      ']': (state) => state.setThrust(state.thrust + LEVER_NUDGE),
    },
  },
];
