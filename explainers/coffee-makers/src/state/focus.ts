import { MACHINE_PARTS, MACHINE_NAME_PARTS, MACHINE_IDS, PART_MACHINE } from '../ids';
import type { MachineId, PartId, PathStepId } from '../ids';
import { PATH_STEP_PARTS } from '../model/path';

export interface FocusInputs {
  machine: MachineId;
  pathStep: PathStepId | null;
}

const MACHINE_NAME_SET: ReadonlySet<PartId> = new Set(
  MACHINE_IDS.map((id) => MACHINE_NAME_PARTS[id]),
);

export function focusParts(
  preset: { highlight: readonly PartId[] },
  state: FocusInputs,
): readonly PartId[] {
  if (state.pathStep) return PATH_STEP_PARTS[state.pathStep];
  if (preset.highlight.length === 0) return preset.highlight;
  const own = preset.highlight.filter((part) => PART_MACHINE[part] === state.machine);
  return own.length > 0 ? own : MACHINE_PARTS[state.machine];
}

export function labelsFor(labels: readonly PartId[], machine: MachineId): readonly PartId[] {
  return labels.filter((part) => PART_MACHINE[part] === machine || MACHINE_NAME_SET.has(part));
}
