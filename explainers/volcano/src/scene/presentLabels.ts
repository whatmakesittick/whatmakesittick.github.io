import type { ViewportSize } from '@core/scene/lens';
import type { LabelPolicy } from '@core/scene/presetBinder';
import type { CameraView, PartId } from '../ids';
import { VIEW_LABELS } from '../state';

const SMALL_AREA_PX = 400;

export interface ShownPicture {
  readonly view: CameraView;
  readonly small: boolean;
}

export function isSmall({ width, height, safe }: ViewportSize): boolean {
  const across = width - safe.left - safe.right;
  const down = height - safe.top - safe.bottom;
  return Math.min(across, down) <= SMALL_AREA_PX;
}

export function labelsOf({ view, small }: ShownPicture): readonly PartId[] {
  const { wide, small: few } = VIEW_LABELS[view];
  return small ? few : wide;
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

  refresh(shown: ShownPicture | null): void {
    const present = shown ? labelsOf(shown) : [];
    if (present === this.present) return;
    this.present = present;
    this.apply();
  }

  private apply(): void {
    const labels = this.on ? new Set<string>(this.present) : NO_LABELS;
    this.policy.setWanted(labels, labels);
  }
}
