import type { Choice, ViewToggle } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import { FIT_IDS } from '../ids';
import type { ViewId } from '../ids';
import type { HumanoidRobotStoreState } from '../state';
import { CABLES_ICON, FORCES_ICON, LABELS_ICON, SHELL_ICON } from './icons';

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
  viewToggle('shell', 'S', SHELL_ICON),
  viewToggle('forces', 'F', FORCES_ICON),
  viewToggle('cables', 'C', CABLES_ICON),
  viewToggle('labels', 'L', LABELS_ICON),
];
