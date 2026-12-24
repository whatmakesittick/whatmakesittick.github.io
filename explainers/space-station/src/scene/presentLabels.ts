import type { LabelPolicy } from '@core/scene/presetBinder';
import { PART_IDS } from '../ids';
import type { AssemblyState, PartId } from '../ids';
import { isLoopStopped } from '../model';
import type { DetailId } from './parts/detail';

type Shows = (state: AssemblyState) => boolean;

const always: Shows = () => true;
const withCoolant: Shows = ({ view }) => view.coolant;
const withOpenWalls: Shows = ({ view }) => !view.walls;
const loopStands: Shows = ({ run }) => isLoopStopped(run.phase);
const whileLoopRuns: Shows = (state) => withOpenWalls(state) && !loopStands(state);
const whileLoopStands: Shows = (state) => withOpenWalls(state) && loopStands(state);
const pumpInPlace: Shows = ({ run }) => run.repair.oldCarry < 1 || run.phaseId === 'restart';
const spareOnItsWay: Shows = ({ run }) => run.repair.spareCarry > 0 && run.phaseId !== 'restart';
const duringRepair: Shows = ({ run }) => run.phaseId === 'remove' || run.phaseId === 'install';

const IN_PICTURE: Readonly<Partial<Record<PartId, Shows>>> = {
  loopA: withCoolant,
  loopB: withCoolant,
  coldPlate: whileLoopRuns,
  waterLoop: whileLoopRuns,
  rack: whileLoopStands,
  exchangerA: loopStands,
  pump: withOpenWalls,
  tank: withOpenWalls,
  valve: withOpenWalls,
  bypass: withOpenWalls,
  pumpModule: pumpInPlace,
  sparePump: spareOnItsWay,
  jumperBox: ({ run }) => run.repair.jumperBox > 0,
  arm: duringRepair,
  walkers: ({ run }) => run.repair.walkers > 0,
};

const COMES_WITH: Readonly<Partial<Record<PartId, DetailId>>> = {
  loopA: 'inside',
  loopB: 'inside',
  rack: 'inside',
  coldPlate: 'inside',
  waterLoop: 'inside',
  exchangerA: 'inside',
  exchangerB: 'inside',
  pump: 'site',
  tank: 'site',
  valve: 'site',
  bypass: 'site',
  fluidLines: 'site',
  jumperBox: 'site',
  sparePump: 'site',
  walkers: 'site',
};

export function partsInPicture(
  state: AssemblyState,
  arrived: ReadonlySet<DetailId>,
): readonly PartId[] {
  return PART_IDS.filter((id) => {
    const detail = COMES_WITH[id];
    return (!detail || arrived.has(detail)) && (IN_PICTURE[id] ?? always)(state);
  });
}

function only(ids: ReadonlySet<string>, present: readonly string[]): ReadonlySet<string> {
  return new Set(present.filter((id) => ids.has(id)));
}

export class PresentLabels implements LabelPolicy {
  private readonly policy: LabelPolicy;
  private wanted: ReadonlySet<string> = new Set();
  private pinned: ReadonlySet<string> = new Set();
  private present: readonly PartId[] = [];

  constructor(policy: LabelPolicy) {
    this.policy = policy;
  }

  setWanted(wanted: ReadonlySet<string>, pinned: ReadonlySet<string>): void {
    this.wanted = wanted;
    this.pinned = pinned;
    this.apply();
  }

  refresh(present: readonly PartId[]): void {
    if (present.join() === this.present.join()) return;
    this.present = present;
    this.apply();
  }

  private apply(): void {
    this.policy.setWanted(only(this.wanted, this.present), only(this.pinned, this.present));
  }
}
