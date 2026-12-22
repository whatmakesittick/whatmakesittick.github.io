import type { Choice, ViewToggle } from '@core/explainer';
import { LABELS_ICON } from '@core/ui/icons';
import { parseOption } from '@core/ui/parse';
import { viewToggle } from '@core/ui/viewToggles';
import { PROPELLER_SET_IDS } from '../ids';
import type { ViewId } from '../ids';
import type { AirTaxiStoreState } from '../state';
import { AIRFLOW_ICON, CUTAWAY_ICON, FORCES_ICON } from './icons';

export function propellersOf(state: AirTaxiStoreState): string {
  return state.propellers;
}

export function applyPropellers(state: AirTaxiStoreState, value: string): void {
  state.setPropellers(parseOption(value, PROPELLER_SET_IDS));
}

export const AIR_TAXI_CHOICES: readonly Choice<AirTaxiStoreState>[] = [
  {
    id: 'propellers',
    labelKey: 'controls.propellers',
    shortcut: 'P',
    options: PROPELLER_SET_IDS.map((id) => ({
      value: id,
      labelKey: `controls.propellerOptions.${id}`,
    })),
    select: propellersOf,
    apply: applyPropellers,
  },
];

export const VIEW_TOGGLES: readonly ViewToggle<ViewId>[] = [
  viewToggle('forces', 'F', FORCES_ICON),
  viewToggle('airflow', 'A', AIRFLOW_ICON),
  viewToggle('cutaway', 'C', CUTAWAY_ICON),
  viewToggle('labels', 'L', LABELS_ICON),
];
