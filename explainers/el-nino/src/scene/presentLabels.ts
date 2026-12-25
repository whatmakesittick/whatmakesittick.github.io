import type { ViewportSize } from '@core/scene/lens';
import type { LabelPolicy } from '@core/scene/presetBinder';
import type { PartId, PresetId } from '../ids';
import { PRESETS } from '../state';

const SMALL_AREA_PX = 400;
const REAL_PROPORTIONS_LABELS: readonly PartId[] = ['wholeOcean', 'indonesia', 'southAmerica'];

export interface Picture {
  preset: PresetId;
  trueShape: boolean;
  small: boolean;
}

export function isSmall({ width, height, safe }: ViewportSize): boolean {
  const across = width - safe.left - safe.right;
  const down = height - safe.top - safe.bottom;
  return Math.min(across, down) <= SMALL_AREA_PX;
}

export function labelsOf({ preset, trueShape, small }: Picture): readonly PartId[] {
  if (trueShape) return REAL_PROPORTIONS_LABELS;
  return small ? PRESETS[preset].smallLabels : PRESETS[preset].labels;
}

const NO_LABELS: ReadonlySet<string> = new Set();

export class PresentLabels implements LabelPolicy {
  private readonly policy: LabelPolicy;
  private on = false;
  private present: readonly PartId[] = [];

  constructor(policy: LabelPolicy) {
    this.policy = policy;
  }

  setWanted(wanted: ReadonlySet<string>): void {
    this.on = wanted.size > 0;
    this.apply();
  }

  refresh(picture: Picture): void {
    const present = labelsOf(picture);
    if (present === this.present) return;
    this.present = present;
    this.apply();
  }

  private apply(): void {
    const labels = this.on ? new Set<string>(this.present) : NO_LABELS;
    this.policy.setWanted(labels, labels);
  }
}
