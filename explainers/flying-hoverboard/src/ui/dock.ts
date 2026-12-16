import type { Choice, ViewToggle } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import { MOTORS_CHOICES, RIDER_KGS } from '../ids';
import type { RiderKg, ViewId } from '../ids';
import type { HoverboardStoreState } from '../state';

const AIRFLOW_ICON =
  '<path d="M3.5 4.5h17" /><path d="M7 8c-1.2 2.5 1.2 4.5 0 7.5" /><path d="M12 8v10.5" /><path d="m9.5 16 2.5 2.5 2.5-2.5" /><path d="M17 8c1.2 2.5-1.2 4.5 0 7.5" />';
const FORCES_ICON =
  '<circle class="icon-fill" cx="12" cy="12" r="2" /><path d="M12 9V3" /><path d="m9 6 3-3 3 3" /><path d="M12 15v6" /><path d="m9 18 3 3 3-3" />';
const CENTRE_OF_MASS_ICON =
  '<circle cx="12" cy="12" r="8" /><path class="icon-fill" d="M12 4a8 8 0 0 1 8 8h-8Z" /><path class="icon-fill" d="M12 20a8 8 0 0 1-8-8h8Z" />';
const LABELS_ICON =
  '<path d="M3.5 11.5V4.5a1 1 0 0 1 1-1h7l9 9-8 8Z" /><circle cx="8" cy="8" r="1.6" />';

export const RIDER_OPTIONS: readonly string[] = RIDER_KGS.map(String);

function parseRiderKg(value: string): RiderKg {
  return Number(parseOption(value, RIDER_OPTIONS)) as RiderKg;
}

export const HOVERBOARD_CHOICES: readonly Choice<HoverboardStoreState>[] = [
  {
    id: 'rider',
    labelKey: 'controls.rider',
    shortcut: 'M',
    options: RIDER_OPTIONS.map((value) => ({
      value,
      labelKey: `controls.riderOptions.${value}`,
    })),
    select: (state) => String(state.riderKg),
    apply: (state, value) => state.setRiderKg(parseRiderKg(value)),
  },
  {
    id: 'motors',
    labelKey: 'controls.motors',
    shortcut: 'O',
    options: MOTORS_CHOICES.map((value) => ({
      value,
      labelKey: `controls.motorsOptions.${value}`,
    })),
    select: (state) => state.motors,
    apply: (state, value) => state.setMotors(parseOption(value, MOTORS_CHOICES)),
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
  viewToggle('airflow', 'A', AIRFLOW_ICON),
  viewToggle('forces', 'F', FORCES_ICON),
  viewToggle('centreOfMass', 'C', CENTRE_OF_MASS_ICON),
  viewToggle('labels', 'L', LABELS_ICON),
];
