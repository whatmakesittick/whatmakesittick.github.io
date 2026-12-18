import type { Choice, ViewToggle } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import { SOIL_IDS } from '../ids';
import type { ViewId } from '../ids';
import type { TunnelStoreState } from '../state';

const GROUND_ICON =
  '<path d="M3 5.5c3-1.5 6 1.5 9 0s6-1.5 9 0" /><path d="M3 10.5h4.5" /><path d="M16.5 10.5H21" /><path d="M3 19.5h18" /><circle cx="12" cy="13" r="4" />';
const FLOW_ICON =
  '<path d="M3 8h16" /><path d="m16 5 3 3-3 3" /><path d="M21 16H5" /><path d="m8 13-3 3 3 3" />';
const FORCES_ICON =
  '<circle class="icon-fill" cx="12" cy="12" r="2" /><path d="M9 12H3" /><path d="m6 9-3 3 3 3" /><path d="M15 12h6" /><path d="m18 9 3 3-3 3" />';
const LABELS_ICON =
  '<path d="M3.5 11.5V4.5a1 1 0 0 1 1-1h7l9 9-8 8Z" /><circle cx="8" cy="8" r="1.6" />';

export function soilOf(state: TunnelStoreState): string {
  return state.soil;
}

export function applySoil(state: TunnelStoreState, value: string): void {
  state.setSoil(parseOption(value, SOIL_IDS));
}

export const TUNNEL_CHOICES: readonly Choice<TunnelStoreState>[] = [
  {
    id: 'soil',
    labelKey: 'controls.soil',
    shortcut: 'O',
    options: SOIL_IDS.map((id) => ({ value: id, labelKey: `controls.soilOptions.${id}` })),
    select: soilOf,
    apply: applySoil,
  },
];

function viewToggle(view: ViewId, shortcut: string, icon: string): ViewToggle {
  return {
    view,
    shortcut,
    nameKey: `controls.views.${view}.name`,
    shortKey: `controls.views.${view}.short`,
    hintKey: `controls.views.${view}.hint`,
    icon,
  };
}

export const VIEW_TOGGLES: readonly ViewToggle[] = [
  viewToggle('ground', 'G', GROUND_ICON),
  viewToggle('flow', 'S', FLOW_ICON),
  viewToggle('forces', 'F', FORCES_ICON),
  viewToggle('labels', 'L', LABELS_ICON),
];
