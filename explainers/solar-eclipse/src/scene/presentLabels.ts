import type { LabelPolicy } from '@core/scene/presetBinder';
import type { AssemblyState, CityId, GroundReading, PartId, SkyBodyId, SpaceReading } from '../ids';

export type LightAtTheRim = 'bead' | 'diamond' | null;

export interface ShownPicture {
  readonly state: AssemblyState;
  readonly small: boolean;
  readonly closed: number;
  readonly turned: boolean;
  readonly light: LightAtTheRim;
}

const PINS: Readonly<Record<CityId, PartId>> = {
  tarifa: 'pinTarifa',
  luxor: 'pinLuxor',
  mecca: 'pinMecca',
  leon: 'pinLeon',
  madrid: 'pinMadrid',
  paris: 'pinParis',
  berlin: 'pinBerlin',
  kyiv: 'pinKyiv',
};

const APART = 0.12;
const PLAIN_TO_SEE = 0.5;
const CRESCENTS_GONE = 0.997;
const STREAMERS_FROM = 3;
const MOST_LABELS = 6;

type Parts = readonly PartId[];

function spotOf({ spot }: SpaceReading): Parts {
  return spot?.dark ? ['spot'] : [];
}

function apartFromThePin({ spot, pin }: SpaceReading): boolean {
  if (!spot || !pin) return false;
  return Math.hypot(...spot.at.map((value, axis) => value - pin.at[axis])) > APART;
}

function monthLabels({ months }: SpaceReading, small: boolean): Parts {
  const ghosts: Parts = [
    ...(months?.chosen === 'feb6' ? [] : ['moonFebruary' as const]),
    ...(months?.chosen === 'aug2' ? [] : ['moonAugust' as const]),
  ];
  if (!small) return ['orbit', 'sunLine', 'moon', 'earth', ...ghosts];
  return ghosts.length < 2 ? ['orbit', 'moon', ...ghosts] : ['orbit', ...ghosts];
}

function trackLabels(reading: SpaceReading, small: boolean): Parts {
  const { shown, chosen } = reading.tracks;
  const named = shown && !small && (chosen === 'aug2' || chosen === 'last');
  return [...spotOf(reading), ...(named ? (['trackNow', 'trackLast'] as const) : [])];
}

function spaceLabels({ view, space }: AssemblyState, small: boolean): Parts {
  if (!space) return [];
  switch (view) {
    case 'far':
      return small ? ['moon', 'earth'] : ['moon', 'earth', 'umbra'];
    case 'months':
      return monthLabels(space, small);
    case 'spot':
    case 'globe':
      return trackLabels(space, small);
    case 'probe':
      return ['probe', ...spotOf(space)];
    case 'place':
      return [
        ...(space.pin ? [PINS[space.pin.place]] : []),
        ...(apartFromThePin(space) ? spotOf(space) : []),
      ];
    default:
      return small
        ? ['moon', ...spotOf(space)]
        : ['moon', 'umbra', 'penumbra', ...spotOf(space), 'earth'];
  }
}

function skyLabels(
  { look, bodies, glasses }: GroundReading,
  { small, turned }: ShownPicture,
): Parts {
  if (glasses) return look.dark ? [] : ['groundSun'];
  if (!look.dark) {
    return small ? ['lighthouse', 'morocco'] : ['groundSun', 'lighthouse', 'morocco', 'spain'];
  }
  const outToSee = (id: SkyBodyId & PartId): Parts => {
    const body = bodies.find((candidate) => candidate.id === id);
    return body && body.shown > PLAIN_TO_SEE ? [id] : [];
  };
  if (small) return ['glow', ...outToSee('jupiter')];
  const aside = turned ? [...outToSee('sirius'), ...outToSee('saturn'), 'spain' as const] : [];
  return [
    'glow',
    ...outToSee('venus'),
    ...outToSee('jupiter'),
    ...outToSee('mercury'),
    ...aside,
    'lighthouse',
    'morocco',
  ];
}

function groundLabels(shown: ShownPicture, ground: GroundReading): Parts {
  if (shown.state.view === 'horizon') return skyLabels(ground, shown);
  return ground.look.covered > CRESCENTS_GONE || ground.glasses ? [] : ['crescents'];
}

function sunLabels({ state, small, light }: ShownPicture): Parts {
  const { view, sun } = state;
  if (view === 'disc') return ['moonDisc', 'sunDisc'];
  if (sun?.filter) return [];
  const atTheRim: Parts = light ? [light] : [];
  if (view === 'edge') return small ? atTheRim : [...atTheRim, 'pinkRim'];
  const diamond = light === 'diamond' ? atTheRim : [];
  if (small) return [...diamond, 'corona', 'prominence'];
  const besideTheGlare: Parts = light ? diamond : ['pinkRim'];
  const faint: Parts = sun && sun.exposure < STREAMERS_FROM ? [] : ['streamer'];
  return ['corona', ...faint, 'prominence', ...besideTheGlare];
}

export function labelsOf(shown: ShownPicture): Parts {
  const { state, small } = shown;
  if (state.ground)
    return groundLabels(shown, state.ground).slice(0, shown.turned ? undefined : MOST_LABELS);
  return state.sun ? sunLabels(shown) : spaceLabels(state, small);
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
    const labels = shown && shown.closed === 0 ? labelsOf(shown) : [];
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
