import type { LabelPolicy } from '@core/scene/presetBinder';
import { CITY_PINS } from '../ids';
import type { AssemblyState, PartId } from '../ids';
import { CITIES, standFacts } from '../model';
import { siteOn } from './stage';

export interface ShownPicture {
  readonly state: AssemblyState;
  readonly small: boolean;
  readonly closed: number;
  readonly eye: readonly [x: number, y: number, z: number];
}

type Parts = readonly PartId[];

const MOST = { wide: 6, small: 3 } as const;
const UNCOUNTED: ReadonlySet<PartId> = new Set([
  'height100',
  'height200',
  'height300',
  'p1',
  'p2',
  'p3',
  'p4',
  'p5',
]);
const BREAKUP_UNITS = { from: 50, to: 82 } as const;
const RAYS_FROM = 0.5;
const PATCHES_FROM = 0.4;
const PINK_FROM_KEV = 8;
const RED_TO_KEV = 6;
const CUT_FROM = 0.01;
const ISLAND_FROM = 0.01;
const JET_S = { from: 12, to: 300 } as const;
const HORIZON_RADII = 1.02;

function when(shown: boolean, ...parts: Parts): Parts {
  return shown ? parts : [];
}

function lightInTheSky({ unit, burst, wind, place }: AssemblyState): Parts {
  if (!wind.south || unit < BREAKUP_UNITS.from) return ['arc'];
  if (unit >= BREAKUP_UNITS.to) return when(burst.patch > PATCHES_FROM, 'patch');
  return [
    ...when(burst.ray > RAYS_FROM, 'rays'),
    ...when(standFacts(place.standKm).look === 'crown', 'corona'),
  ];
}

function skyLabels(state: AssemblyState, small: boolean): Parts {
  const light = [...when(state.lines, 'fieldLine'), ...lightInTheSky(state)];
  const inView: Parts = [...light, 'vega', 'polaris'];
  return small ? inView.slice(0, MOST.small) : inView;
}

function curtainLabels({ light, burst }: AssemblyState, small: boolean): Parts {
  const { filter } = light;
  const energyKeV = light.energyKeV ?? burst.energyKeV;
  const colours: Parts =
    filter === 'all'
      ? [
          'green',
          ...when(energyKeV < RED_TO_KEV, 'red'),
          ...when(energyKeV > PINK_FROM_KEV, 'pinkHem'),
          ...when(!small, 'violet'),
        ]
      : [filter];
  return small
    ? [...colours, 'height100', 'height200']
    : [...colours, 'station', 'airliner', 'height100', 'height200', 'height300'];
}

function facesTheEye({ ring }: AssemblyState, eye: ShownPicture['eye']): boolean {
  const { x, y, z } = siteOn(CITIES[ring.city]);
  return x * eye[0] + y * eye[1] + z * eye[2] > HORIZON_RADII;
}

function ringLabels({ state, small, eye }: ShownPicture): Parts {
  const pin = when(facesTheEye(state, eye), CITY_PINS[state.ring.city]);
  return small ? ['oval', ...pin] : ['oval', 'pole', ...pin, 'airglow'];
}

function tailLabels({ tail, seconds }: AssemblyState, small: boolean): Parts {
  const cut = tail.cut > CUT_FROM;
  const knot = when(cut, 'reconnection');
  if (small) return [...knot, 'p1', 'p2'];
  return [
    ...knot,
    ...when(cut && seconds >= JET_S.from && seconds <= JET_S.to, 'jet'),
    ...when(tail.island > ISLAND_FROM, 'plasmoid'),
    'p1',
    'p2',
    'p3',
    'p4',
    'p5',
  ];
}

export function labelsOf(shown: ShownPicture): Parts {
  const { state, small } = shown;
  switch (state.view) {
    case 'sky':
      return skyLabels(state, small);
    case 'bay':
      return small
        ? ['oval', 'pinChurchill']
        : ['oval', 'pinChurchill', 'pinGillam', 'pinRankin', 'airglow'];
    case 'ring':
      return ringLabels(shown);
    case 'curtain':
      return curtainLabels(state, small);
    case 'whole':
      return small
        ? ['solarWind', 'magnetopause', 'magnetotail']
        : ['solarWind', 'imf', 'bowShock', 'magnetopause', 'magnetotail', 'earth'];
    case 'tail':
      return tailLabels(state, small);
  }
}

export function mostLabels(small: boolean): number {
  return small ? MOST.small : MOST.wide;
}

export function counted(parts: Parts): Parts {
  return parts.filter((part) => !UNCOUNTED.has(part));
}

export const HOLD_UNITS = 0.3;
const ROUNDING = 1e-6;
const NO_LABELS: ReadonlySet<string> = new Set();

function situationOf({ state, small, closed }: ShownPicture): string {
  const { view, lines, wind, place, light, ring } = state;
  return [
    view,
    small,
    closed === 0,
    lines,
    wind.south,
    place.standKm,
    light.energyKeV,
    light.filter,
    ring.city,
    ring.midnightDeg,
  ].join(' ');
}

export class PresentLabels implements LabelPolicy {
  private readonly policy: LabelPolicy;
  private on = false;
  private situation = '';
  private present = '';
  private changedAt = 0;
  private labels: ReadonlySet<string> = NO_LABELS;

  constructor(policy: LabelPolicy) {
    this.policy = policy;
  }

  setWanted(wanted: ReadonlySet<string>): void {
    this.on = wanted.size > 0;
    this.apply();
  }

  refresh(shown: ShownPicture | null): void {
    if (!shown) return;
    const labels = shown.closed === 0 ? labelsOf(shown) : [];
    const present = labels.join(' ');
    if (present === this.present) return;
    const situation = situationOf(shown);
    const { unit } = shown.state;
    const held = Math.abs(unit - this.changedAt) < HOLD_UNITS - ROUNDING;
    if (held && situation === this.situation) return;
    this.situation = situation;
    this.present = present;
    this.changedAt = unit;
    this.labels = new Set(labels);
    this.apply();
  }

  private apply(): void {
    const labels = this.on ? this.labels : NO_LABELS;
    this.policy.setWanted(labels, labels);
  }
}
