import type { LabelPolicy } from '@core/scene/presetBinder';
import type { AssemblyState } from '../ids';
import { labelsOf } from '../model/marks';

export interface ShownPicture {
  readonly state: AssemblyState;
  readonly small: boolean;
}

const NO_LABELS: ReadonlySet<string> = new Set();

export class PresentLabels implements LabelPolicy {
  private readonly policy: LabelPolicy;
  private on = false;
  private present = '';
  private labels: ReadonlySet<string> = NO_LABELS;

  constructor(policy: LabelPolicy) {
    this.policy = policy;
  }

  setWanted(wanted: ReadonlySet<string>): void {
    this.on = wanted.size > 0;
    this.apply();
  }

  refresh(shown: ShownPicture | null): void {
    const labels = shown ? labelsOf(shown.state, shown.small) : [];
    const present = labels.join(' ');
    if (present === this.present) return;
    this.present = present;
    this.labels = new Set(labels);
    this.apply();
  }

  private apply(): void {
    const labels = this.on ? this.labels : NO_LABELS;
    this.policy.setWanted(labels, labels);
  }
}
