import type { ViewportSize } from '@core/scene/lens';
import type { LabelPolicy } from '@core/scene/presetBinder';
import type { PartId } from '../ids';
import { PRESETS, viewOf } from '../state';
import type { ViewSource } from '../state';

const SMALL_AREA_PX = 400;
const REAL_PROPORTIONS_LABELS: readonly PartId[] = ['wholeOcean', 'indonesia', 'southAmerica'];
const SMALL_WEST_LABELS: readonly PartId[] = ['indonesia', 'warmLayer'];

function namePiura(labels: readonly PartId[]): readonly PartId[] {
  return labels.map((part) => (part === 'southAmerica' ? 'piura' : part));
}

const { storms } = PRESETS;
const PIURA_LABELS = {
  labels: namePiura(storms.labels),
  smallLabels: namePiura(storms.smallLabels),
};

export function isSmall({ width, height, safe }: ViewportSize): boolean {
  const across = width - safe.left - safe.right;
  const down = height - safe.top - safe.bottom;
  return Math.min(across, down) <= SMALL_AREA_PX;
}

export function labelsOf(source: ViewSource, small: boolean): readonly PartId[] {
  const { labels, smallLabels } = source.place === 'piura' ? PIURA_LABELS : PRESETS[source.preset];
  const view = viewOf(source);
  if (view === 'sheet') return REAL_PROPORTIONS_LABELS;
  if (!small) return labels;
  return view === 'west' ? SMALL_WEST_LABELS : smallLabels;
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

  refresh(source: ViewSource, small: boolean): void {
    const present = labelsOf(source, small);
    if (present === this.present) return;
    this.present = present;
    this.apply();
  }

  private apply(): void {
    const labels = this.on ? new Set<string>(this.present) : NO_LABELS;
    this.policy.setWanted(labels, labels);
  }
}
