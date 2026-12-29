import type { ViewportSize } from '@core/scene/lens';
import type { LabelPolicy } from '@core/scene/presetBinder';
import type { AssemblyState, CameraView, MassPartId, PartId } from '../ids';

const SMALL_AREA_PX = 400;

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
const ON_THE_PAD = [
  'boosters',
  'coreStage',
  'upperStage',
  'orion',
  'escapeTower',
  'launchTower',
] as const satisfies readonly PartId[];
const IN_THE_CLIMB = [
  'boosters',
  'escapeTower',
  'coreStage',
  'upperStage',
  'orion',
] as const satisfies readonly PartId[];
const UNDER_CHUTES = always('drogues', 'mains', 'cabin');
const EVERY_GHOST = [
  'goneBoosters',
  'goneTower',
  'goneCore',
  'goneUpper',
  'goneModule',
  'cabin',
] as const satisfies readonly PartId[];

const LABELS: Readonly<Record<CameraView, LabelSet>> = {
  pad: {
    wide: ON_THE_PAD,
    small: ['orion', 'coreStage', 'boosters'],
    cutWide: [...ON_THE_PAD, ...TANKS],
    cutSmall: TANKS,
  },
  climb: {
    wide: IN_THE_CLIMB,
    small: ['boosters', 'coreStage', 'orion'],
    cutWide: [...IN_THE_CLIMB, ...TANKS],
  },
  upper: { wide: ['upperStage', 'orion', 'earth'], small: ['upperStage', 'orion'] },
  orbit: { wide: ['cabin', 'module', 'wings', 'earth'], small: ['cabin', 'module', 'earth'] },
  moon: {
    wide: ['cabin', 'module', 'wings', 'moon', 'earth'],
    small: ['moon', 'earth', 'cabin'],
  },
  capsule: { wide: ['cabin', 'heatShield', 'module'], small: ['heatShield', 'cabin'] },
  chutes: UNDER_CHUTES,
  sea: UNDER_CHUTES,
  whole: {
    wide: EVERY_GHOST,
    small: ['goneBoosters', 'goneCore', 'goneUpper', 'goneModule', 'cabin'],
  },
  standing: { wide: EVERY_GHOST, small: ['cabin', 'goneCore', 'goneBoosters'] },
  booster: {
    wide: ['propellant', 'hollow', 'star', 'igniter', 'nozzle'],
    small: ['propellant', 'hollow', 'star'],
  },
  core: always('oxygenTank', 'hydrogenTank', 'oxygenPipe', 'engines'),
  engines: always('engine2047', 'engine2059', 'engine2062', 'engine2061'),
  fitting: {
    wide: ['hydrogenPipe', 'seals', 'rocketPlate', 'groundPlate'],
    small: ['seals', 'hydrogenPipe'],
  },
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

export type LabelSource = Pick<AssemblyState, 'view' | 'look' | 'show' | 'mass'>;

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

function chosen({ view, look }: LabelSource, small: boolean): readonly PartId[] {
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
  return chosen(source, small).map(renamed).filter(left);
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
