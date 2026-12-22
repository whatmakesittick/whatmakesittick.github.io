import type { LabelPolicy } from '@core/scene/presetBinder';
import { PART_IDS } from '../ids';
import type { AssemblyState, PartId } from '../ids';
import { hasVisibleLegs, hasVisiblePlasma, showsMeeting } from './partParameters';

type Shows = (state: AssemblyState) => boolean;

const LEAST_STRENGTH = 0.2;

const always: Shows = () => true;
const withMagnets: Shows = ({ view }) => view.magnets;
const withPlasma: Shows = ({ view, shot }) => view.plasma && hasVisiblePlasma(shot);
const withLegs: Shows = ({ view, shot }) => view.plasma && hasVisibleLegs(shot);
const withFieldLines: Shows = ({ view }) => view.fieldLines;
const whileCircling: Shows = (state) => state.view.particles && !showsMeeting(state);
const inFlight: Shows = (state) =>
  showsMeeting(state) &&
  state.reaction.stage === 'flight' &&
  state.reaction.strength > LEAST_STRENGTH;

const IN_PICTURE: Readonly<Record<PartId, Shows>> = {
  magnets: withMagnets,
  solenoid: withMagnets,
  ringCoils: withMagnets,
  vessel: always,
  wall: always,
  legs: withLegs,
  plasma: withPlasma,
  ports: withMagnets,
  cryostat: withMagnets,
  fieldLine: withFieldLines,
  ion: whileCircling,
  electron: whileCircling,
  helium: inFlight,
  neutron: inFlight,
};

export function partsInPicture(state: AssemblyState): readonly PartId[] {
  return PART_IDS.filter((id) => IN_PICTURE[id](state));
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

  refresh(state: AssemblyState | null, opening: boolean): void {
    const present = state && !opening ? partsInPicture(state) : [];
    if (present.join() === this.present.join()) return;
    this.present = present;
    this.apply();
  }

  private apply(): void {
    this.policy.setWanted(only(this.wanted, this.present), only(this.pinned, this.present));
  }
}
