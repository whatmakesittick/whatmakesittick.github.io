import type { Choice, ViewToggle } from '@core/explainer';
import { LABELS_ICON } from '@core/ui/icons';
import { parseOption } from '@core/ui/parse';
import { viewToggle } from '@core/ui/viewToggles';
import { LOOK_IDS, LOOP_OPTION_IDS } from '../ids';
import type { ViewId } from '../ids';
import { loopOf } from '../state';
import type { StationStoreState } from '../state';
import { COOLANT_ICON, WALLS_ICON } from './icons';

export function lookOf({ look }: Pick<StationStoreState, 'look'>): string {
  return look;
}

export function applyLook(state: StationStoreState, value: string): void {
  state.setLook(parseOption(value, LOOK_IDS));
}

function options(group: string, ids: readonly string[]) {
  return ids.map((id) => ({ value: id, labelKey: `controls.${group}.${id}` }));
}

export const STATION_CHOICES: readonly Choice<StationStoreState>[] = [
  {
    id: 'loopB',
    labelKey: 'controls.loopB',
    shortcut: 'B',
    options: options('loopBOptions', LOOP_OPTION_IDS),
    select: loopOf,
    apply: (state, value) => state.setLoopB(parseOption(value, LOOP_OPTION_IDS)),
  },
  {
    id: 'look',
    labelKey: 'controls.look',
    shortcut: 'I',
    options: options('lookOptions', LOOK_IDS),
    select: lookOf,
    apply: applyLook,
  },
];

export const VIEW_TOGGLES: readonly ViewToggle<ViewId>[] = [
  viewToggle('walls', 'W', WALLS_ICON),
  viewToggle('coolant', 'C', COOLANT_ICON),
  viewToggle('labels', 'L', LABELS_ICON),
];
