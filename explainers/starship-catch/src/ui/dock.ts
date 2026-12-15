import type { Choice, ViewToggle } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import { VEHICLE_IDS } from '../ids';
import type { CameraView, PresetId, VehicleId, ViewId } from '../ids';
import { RUN_STARTS, vehicleAt } from '../model';
import { PRESETS } from '../state';
import type { StarshipCatchStoreState } from '../state';

const FORCES_ICON =
  '<circle class="icon-fill" cx="12" cy="12" r="2" /><path d="M12 9V3" /><path d="m9 6 3-3 3 3" /><path d="M12 15v6" /><path d="m9 18 3 3 3-3" />';
const PATH_ICON =
  '<path d="M19 3c-2 6-6 9-9 11s-4 4-4 7" stroke-dasharray="2.5 2.5" /><circle cx="6" cy="21" r="1.6" />';
const ARMS_ICON =
  '<path d="M4 3v18" /><path d="M4 8h16" /><path d="M4 12.5h16" /><path d="M20 6.5v7.5" />';
const LABELS_ICON =
  '<path d="M3.5 11.5V4.5a1 1 0 0 1 1-1h7l9 9-8 8Z" /><circle cx="8" cy="8" r="1.6" />';

type RunStarts = Readonly<Record<VehicleId, number>>;

export const WIDE_STARTS: RunStarts = { booster: 44, ship: 87.5 };
export const CLOSE_STARTS: RunStarts = { booster: 48.5, ship: 93 };

const IN_FRAME_STARTS: Readonly<Partial<Record<CameraView, RunStarts>>> = {
  towerWide: WIDE_STARTS,
  armsWide: WIDE_STARTS,
  catchClose: CLOSE_STARTS,
};

export function vehicleOf(state: StarshipCatchStoreState): string {
  return vehicleAt(state.phase);
}

function runStart(preset: PresetId, vehicle: VehicleId): number {
  const starts = IN_FRAME_STARTS[PRESETS[preset].camera] ?? RUN_STARTS;
  return starts[vehicle];
}

export function applyVehicleChoice(state: StarshipCatchStoreState, value: string): void {
  state.setPhase(runStart(state.preset, parseOption(value, VEHICLE_IDS)));
}

export const STARSHIP_CATCH_CHOICES: readonly Choice<StarshipCatchStoreState>[] = [
  {
    id: 'vehicle',
    labelKey: 'controls.vehicle',
    shortcut: 'V',
    options: VEHICLE_IDS.map((id) => ({ value: id, labelKey: `controls.vehicleOptions.${id}` })),
    select: vehicleOf,
    apply: applyVehicleChoice,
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
  viewToggle('forces', 'F', FORCES_ICON),
  viewToggle('path', 'P', PATH_ICON),
  viewToggle('arms', 'A', ARMS_ICON),
  viewToggle('labels', 'L', LABELS_ICON),
];
