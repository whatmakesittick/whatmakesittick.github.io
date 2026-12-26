import type { ViewportSize } from '@core/scene/lens';
import type { LabelPolicy } from '@core/scene/presetBinder';
import type { PartId, PhaseId, RaceId, RouteId, StageId } from '../ids';
import { phaseAt, runOf, stageAt } from '../model/clock';
import { PRESETS } from '../state';
import type { LabelSet, LabelSource } from '../state';

const SMALL_AREA_PX = 400;
const RING_SPEAKS_FROM_KM = 700;

function always(...labels: readonly PartId[]): LabelSet {
  return { labels, smallLabels: labels };
}

const RACE_LABELS: Readonly<Record<RaceId, LabelSet>> = {
  short: { labels: ['station', 'london', 'laser', 'cable'], smallLabels: ['laser', 'cable'] },
  middle: always('boat', 'station', 'laser', 'cable'),
  long: always('newYork', 'london', 'laser', 'cable'),
};

const STAGE_LABELS: Readonly<Record<StageId, LabelSet>> = {
  launch: PRESETS.life,
  climb: always('engine'),
  work: always('wings', 'engine'),
  dodge: { labels: ['debris', 'wings'], smallLabels: ['debris'] },
  fall: always('glow'),
};

type TripLabels = Readonly<Record<PhaseId, readonly PartId[]>>;

const SMALL_TRIP_LABELS: TripLabels = {
  send: ['boat'],
  up: ['message', 'boat'],
  space: ['message', 'boat'],
  down: ['station'],
  london: ['london'],
  back: ['message'],
};

function tripLabels(onlyAtSea: readonly PartId[]): TripLabels {
  const without = (labels: readonly PartId[]) =>
    labels.filter((label) => !onlyAtSea.includes(label));
  const places = without(['boat', 'firstSatellite', 'laser', 'lastSatellite', 'station', 'london']);
  return {
    send: ['message', ...places],
    up: ['message', ...places.filter((label) => label !== 'firstSatellite')],
    space: places,
    down: places,
    london: without(['boat', 'firstSatellite', 'lastSatellite', 'cable', 'london']),
    back: places,
  };
}

const TRIP_LABELS: Readonly<Record<RouteId, TripLabels>> = {
  ocean: tripLabels([]),
  near: tripLabels(['laser', 'lastSatellite']),
};

const LOW_LABELS: LabelSet = { labels: PRESETS.low.labels, smallLabels: ['lowOrbit'] };
const FEW_LABELS: LabelSet = always('reader');

const NO_LABELS: ReadonlySet<string> = new Set();

export function isSmall({ width, height, safe }: ViewportSize): boolean {
  const across = width - safe.left - safe.right;
  const down = height - safe.top - safe.bottom;
  return Math.min(across, down) <= SMALL_AREA_PX;
}

function chapterLabels({ preset, height, net }: LabelSource): LabelSet {
  if (preset === 'low' && height >= RING_SPEAKS_FROM_KM) return LOW_LABELS;
  if (preset === 'net' && (net === 'one' || net === 'orbit')) return FEW_LABELS;
  return PRESETS[preset];
}

function labelSetOf(source: LabelSource): LabelSet {
  const { race, trip, preset, route, phase } = source;
  if (race !== null) return RACE_LABELS[race];
  if (runOf(source) === 'life') return STAGE_LABELS[stageAt(phase)];
  if (!trip && preset !== 'laser') return chapterLabels(source);
  const moment = phaseAt(phase);
  return { labels: TRIP_LABELS[route][moment], smallLabels: SMALL_TRIP_LABELS[moment] };
}

export function labelsOf(source: LabelSource, small: boolean): readonly PartId[] {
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

  refresh(source: LabelSource, small: boolean): void {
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
