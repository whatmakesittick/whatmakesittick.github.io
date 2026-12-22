import type { Choice, ViewToggle } from '@core/explainer';
import { LABELS_ICON } from '@core/ui/icons';
import { parseOption } from '@core/ui/parse';
import { viewToggle } from '@core/ui/viewToggles';
import { FIT_IDS } from '../ids';
import type { ViewId } from '../ids';
import type { HumanoidRobotStoreState } from '../state';
import { CABLES_ICON, FORCES_ICON, SHELL_ICON } from './icons';

export function fitOf(state: HumanoidRobotStoreState): string {
  return state.fit;
}

export function applyFit(state: HumanoidRobotStoreState, value: string): void {
  state.setFit(parseOption(value, FIT_IDS));
}

export const ROBOT_CHOICES: readonly Choice<HumanoidRobotStoreState>[] = [
  {
    id: 'fit',
    labelKey: 'controls.fit',
    shortcut: 'P',
    options: FIT_IDS.map((id) => ({
      value: id,
      labelKey: `controls.fitOptions.${id}`,
    })),
    select: fitOf,
    apply: applyFit,
  },
];

export const VIEW_TOGGLES: readonly ViewToggle<ViewId>[] = [
  viewToggle('shell', 'S', SHELL_ICON),
  viewToggle('forces', 'F', FORCES_ICON),
  viewToggle('cables', 'C', CABLES_ICON),
  viewToggle('labels', 'L', LABELS_ICON),
];
