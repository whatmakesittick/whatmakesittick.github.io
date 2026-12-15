import type { LabelPolicy } from '@core/scene/presetBinder';
import { BOOSTER_PART_IDS, SHIP_PART_IDS } from '../ids';
import type { AssemblyState, PartId, VehicleId } from '../ids';

const VEHICLE_PARTS: Readonly<Record<VehicleId, ReadonlySet<string>>> = {
  booster: new Set<PartId>(BOOSTER_PART_IDS),
  ship: new Set<PartId>(SHIP_PART_IDS),
};

const NONE: ReadonlySet<string> = new Set();

function shownVehicle({ run }: AssemblyState): VehicleId | null {
  return run.vehicle.visible ? run.vehicle.id : null;
}

export class RunLabels implements LabelPolicy {
  private readonly policy: LabelPolicy;
  private wanted: ReadonlySet<string> = NONE;
  private pinned: ReadonlySet<string> = NONE;
  private vehicle: VehicleId | null = null;

  constructor(policy: LabelPolicy) {
    this.policy = policy;
  }

  setWanted(wanted: ReadonlySet<string>, pinned: ReadonlySet<string>): void {
    this.wanted = wanted;
    this.pinned = pinned;
    this.publish();
  }

  follow(state: AssemblyState): void {
    const vehicle = shownVehicle(state);
    if (vehicle === this.vehicle) return;
    this.vehicle = vehicle;
    this.publish();
  }

  private hidden(id: string): boolean {
    return (Object.keys(VEHICLE_PARTS) as VehicleId[]).some(
      (vehicle) => vehicle !== this.vehicle && VEHICLE_PARTS[vehicle].has(id),
    );
  }

  private keep(ids: ReadonlySet<string>): ReadonlySet<string> {
    return new Set([...ids].filter((id) => !this.hidden(id)));
  }

  private publish(): void {
    this.policy.setWanted(this.keep(this.wanted), this.keep(this.pinned));
  }
}
