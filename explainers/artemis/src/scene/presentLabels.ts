import type { ViewportSize } from '@core/scene/lens';
import type { LabelPolicy } from '@core/scene/presetBinder';
import type { AssemblyState, CameraView, EngineId, MassPartId, PartId, SkyReading } from '../ids';
import { EARTH_RADIUS_KM, MOON_RADIUS_KM, dot } from '../model';

const SMALL_AREA_PX = 400;
const EARTH_NAMED_FROM_RADII = 4;

interface LabelSet {
  readonly wide: readonly PartId[];
  readonly small: readonly PartId[];
  readonly cutWide?: readonly PartId[];
  readonly cutSmall?: readonly PartId[];
}

function always(...labels: readonly PartId[]): LabelSet {
  return { wide: labels, small: labels };
}

const TANKS = ['hydrogenTank', 'oxygenTank'] as const satisfies readonly PartId[];
const UNDER_CHUTES = always('drogues', 'mains', 'cabin');
const FEW_GHOSTS = ['goneCore', 'goneBoosters', 'cabin'] as const satisfies readonly PartId[];

const LABELS: Readonly<Record<CameraView, LabelSet>> = {
  pad: {
    wide: ['boosters', 'coreStage', 'upperStage', 'orion', 'escapeTower', 'launchTower'],
    small: ['orion', 'coreStage', 'boosters'],
    cutWide: ['boosters', 'orion', 'escapeTower', 'launchTower', ...TANKS],
    cutSmall: TANKS,
  },
  climb: {
    wide: ['boosters', 'escapeTower', 'coreStage', 'upperStage', 'orion'],
    small: ['boosters', 'coreStage', 'orion'],
    cutWide: ['boosters', 'escapeTower', 'orion', ...TANKS],
    cutSmall: TANKS,
  },
  upper: { wide: ['upperStage', 'orion', 'earth'], small: ['upperStage', 'orion'] },
  orbit: { wide: ['cabin', 'module', 'wings', 'earth'], small: ['cabin', 'module', 'earth'] },
  moon: { wide: ['cabin', 'moon', 'earth'], small: ['cabin', 'earth'] },
  capsule: { wide: ['cabin', 'heatShield', 'module'], small: ['heatShield', 'cabin'] },
  chutes: UNDER_CHUTES,
  sea: UNDER_CHUTES,
  whole: { wide: ['goneBoosters', 'goneCore', 'goneUpper', 'cabin'], small: FEW_GHOSTS },
  standing: {
    wide: ['goneBoosters', 'goneTower', 'goneCore', 'goneUpper', 'goneModule', 'cabin'],
    small: FEW_GHOSTS,
  },
  booster: {
    wide: ['propellant', 'hollow', 'star', 'igniter', 'nozzle'],
    small: ['propellant', 'hollow', 'star'],
  },
  core: {
    wide: ['oxygenTank', 'hydrogenTank', 'oxygenPipe', 'engines'],
    small: ['oxygenTank', 'hydrogenTank', 'oxygenPipe'],
  },
  engines: always('engine2047', 'engine2059', 'engine2062', 'engine2061'),
  fitting: { wide: ['hydrogenPipe', 'seals', 'rocketPlate', 'groundPlate'], small: ['seals'] },
  path: {
    wide: ['earth', 'moon', 'orion', 'firstDay', 'flownPath'],
    small: ['earth', 'moon', 'orion'],
  },
};

const LEFT_BEHIND: Readonly<Partial<Record<PartId, MassPartId>>> = {
  goneBoosters: 'boosterShells',
  goneTower: 'tower',
  goneCore: 'core',
  goneUpper: 'upper',
  goneModule: 'module',
};

const GONE_IN_THE_CLIMB: Readonly<Partial<Record<PartId, PartId>>> = {
  boosters: 'goneBoosters',
  escapeTower: 'goneTower',
};

const ENGINE_LABELS: Readonly<Record<EngineId, PartId>> = {
  e2047: 'engine2047',
  e2059: 'engine2059',
  e2062: 'engine2062',
  e2061: 'engine2061',
};

export type LabelSource = Pick<AssemblyState, 'view' | 'look' | 'show' | 'mass' | 'sky' | 'engine'>;

export interface ShownPicture {
  readonly state: LabelSource;
  readonly small: boolean;
  readonly closed: number;
}

export function isSmall({ width, height, safe }: ViewportSize): boolean {
  const across = width - safe.left - safe.right;
  const down = height - safe.top - safe.bottom;
  return Math.min(across, down) <= SMALL_AREA_PX;
}

function moonHidesEarth({ earth, moon, moonKm }: SkyReading): boolean {
  return dot(earth, moon) > Math.sqrt(1 - (MOON_RADIUS_KM / moonKm) ** 2);
}

function namesEarth({ view, sky }: LabelSource): boolean {
  if (view === 'path') return true;
  const fillsTheView = view === 'orbit' && sky.radiusKm < EARTH_NAMED_FROM_RADII * EARTH_RADIUS_KM;
  return !fillsTheView && !moonHidesEarth(sky);
}

function chosen({ view, look, engine }: LabelSource, small: boolean): readonly PartId[] {
  if (view === 'engines' && small && engine) return [ENGINE_LABELS[engine]];
  const { wide, small: few, cutWide = wide, cutSmall = few } = LABELS[view];
  if (look === 'cut') return small ? cutSmall : cutWide;
  return small ? few : wide;
}

export function labelsOf(source: LabelSource, small: boolean): readonly PartId[] {
  const { view, show, mass } = source;
  const left = (part: PartId) => {
    const holds = LEFT_BEHIND[part];
    return holds === undefined || mass.parts[holds] === 0;
  };
  const renamed = (part: PartId) => {
    const ghost = view === 'climb' && show.gone ? GONE_IN_THE_CLIMB[part] : undefined;
    return ghost !== undefined && left(ghost) ? ghost : part;
  };
  const tipTaken = view === 'climb' && (show.gone || mass.parts.tower > 0);
  const earthNamed = namesEarth(source);
  const free = (part: PartId) =>
    !(part === 'upperStage' && tipTaken) && (part !== 'earth' || earthNamed);
  return chosen(source, small).filter(free).map(renamed).filter(left);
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
    const labels = shown && shown.closed === 0 ? labelsOf(shown.state, shown.small) : [];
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
