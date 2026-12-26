import type { ViewportSize } from '@core/scene/lens';
import type { LabelPolicy } from '@core/scene/presetBinder';
import type { CameraView, PartId, RaceId, StageId } from '../ids';
import { stageAt } from '../model/clock';
import { PRESETS, viewOf } from '../state';
import type { LabelSet, ViewSource } from '../state';

const SMALL_AREA_PX = 400;

function always(...labels: readonly PartId[]): LabelSet {
  return { labels, smallLabels: labels };
}

const RACE_LABELS: Readonly<Record<RaceId, LabelSet>> = {
  short: always('station', 'london', 'laser', 'cable'),
  middle: always('boat', 'station', 'laser', 'cable'),
  long: always('newYork', 'london', 'laser', 'cable'),
};

const STAGE_LABELS: Readonly<Record<StageId, LabelSet>> = {
  launch: PRESETS.life,
  climb: always('engine'),
  work: always('wings', 'engine'),
  dodge: always('debris', 'wings'),
  fall: always('glow'),
};

const VIEW_LABELS: Readonly<Partial<Record<CameraView, LabelSet>>> = {
  deck: PRESETS.dish,
  ladder: PRESETS.low,
  sky: PRESETS.choice,
  route: PRESETS.laser,
  near: {
    labels: ['message', 'boat', 'firstSatellite', 'station', 'cable', 'london'],
    smallLabels: PRESETS.laser.smallLabels,
  },
  globe: PRESETS.net,
};

const NO_LABELS: ReadonlySet<string> = new Set();

export function isSmall({ width, height, safe }: ViewportSize): boolean {
  const across = width - safe.left - safe.right;
  const down = height - safe.top - safe.bottom;
  return Math.min(across, down) <= SMALL_AREA_PX;
}

function labelSetOf(source: ViewSource): LabelSet {
  if (source.race !== null) return RACE_LABELS[source.race];
  return VIEW_LABELS[viewOf(source)] ?? STAGE_LABELS[stageAt(source.phase)];
}

export function labelsOf(source: ViewSource, small: boolean): readonly PartId[] {
  const { labels, smallLabels } = labelSetOf(source);
  return small ? smallLabels : labels;
}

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
