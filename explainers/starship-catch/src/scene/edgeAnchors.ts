import { Object3D, Vector3 } from 'three';
import { VEHICLE_IDS } from '../ids';
import type { PartId, VehicleId, VehicleReading } from '../ids';
import { BOOSTER, SHIP } from '../model/layout';
import { PART_INFO } from './partInfo';
import { vehicleAxisPoint } from './pose';

type Radial = 'outward' | 'x' | 'z' | '-z';

interface EdgeSpec {
  height: number;
  reach: number;
  radials: readonly Radial[];
}

const HULL: readonly Radial[] = ['outward'];
const SIDES: readonly Radial[] = ['z', '-z'];
const FORWARD_FLAP_MIDDLE = (SHIP.forwardFlaps.bottom + SHIP.forwardFlaps.top) / 2;
const HULL_LABEL_HEIGHT = 0.4;
const MOVED_SQ = 1e-6;

const EDGE_SPECS: Readonly<Record<VehicleId, Partial<Record<PartId, EdgeSpec>>>> = {
  booster: {
    booster: { height: BOOSTER.height * HULL_LABEL_HEIGHT, reach: BOOSTER.radius, radials: HULL },
    gridFins: {
      height: BOOSTER.finHinge,
      reach: BOOSTER.radius + BOOSTER.finSpan,
      radials: ['x', ...SIDES],
    },
    boosterCatchPoints: {
      height: BOOSTER.catchHeight,
      reach: BOOSTER.catchBlock.outer,
      radials: SIDES,
    },
  },
  ship: {
    ship: { height: SHIP.height * HULL_LABEL_HEIGHT, reach: SHIP.radius, radials: HULL },
    shipFlaps: {
      height: FORWARD_FLAP_MIDDLE,
      reach: SHIP.radius + SHIP.forwardFlaps.span,
      radials: SIDES,
    },
    shipCatchPoints: { height: SHIP.catchHeight, reach: SHIP.fitting.outer, radials: SIDES },
  },
};

const EDGE_ENTRIES: Readonly<Record<VehicleId, readonly [PartId, EdgeSpec][]>> = {
  booster: Object.entries(EDGE_SPECS.booster) as [PartId, EdgeSpec][],
  ship: Object.entries(EDGE_SPECS.ship) as [PartId, EdgeSpec][],
};

export const EDGE_PARTS: readonly PartId[] = [...EDGE_ENTRIES.booster, ...EDGE_ENTRIES.ship].map(
  ([part]) => part,
);

export class EdgeAnchors {
  readonly anchors = new Map<PartId, Object3D>();
  private readonly axis = new Vector3();
  private readonly outward = new Vector3();
  private readonly radial = new Vector3();
  private readonly candidate = new Vector3();
  private readonly point = new Vector3();
  private readonly target = new Vector3();
  private vehicle: VehicleReading | null = null;

  constructor(root: Object3D) {
    EDGE_PARTS.forEach((part) => {
      const anchor = new Object3D();
      anchor.name = `edge-${part}`;
      this.anchors.set(part, anchor);
      root.add(anchor);
    });
  }

  setVehicle(vehicle: VehicleReading): void {
    this.vehicle = vehicle;
    VEHICLE_IDS.forEach((id) => {
      const shown = id === vehicle.id && vehicle.visible;
      EDGE_ENTRIES[id].forEach(([part]) => {
        const anchor = this.anchors.get(part);
        if (anchor) anchor.visible = shown;
      });
    });
  }

  update(camera: Vector3): boolean {
    const vehicle = this.vehicle;
    if (!vehicle) return false;
    this.axis.set(-Math.sin(vehicle.tilt), Math.cos(vehicle.tilt), 0);
    let moved = false;
    EDGE_ENTRIES[vehicle.id].forEach(([part, spec]) => {
      const anchor = this.anchors.get(part);
      if (!anchor) return;
      this.point.set(...vehicleAxisPoint(vehicle, spec.height));
      this.outward.subVectors(camera, this.point).cross(this.axis).negate().normalize();
      if (PART_INFO[part].side === 'left') this.outward.negate();
      this.pick(spec.radials, vehicle.tilt);
      this.target.copy(this.point).addScaledVector(this.radial, spec.reach);
      if (anchor.position.distanceToSquared(this.target) > MOVED_SQ) moved = true;
      anchor.position.copy(this.target);
    });
    return moved;
  }

  private pick(radials: readonly Radial[], tilt: number): void {
    let best = -Infinity;
    radials.forEach((radial) => {
      this.direction(radial, tilt, this.candidate);
      const reach = this.candidate.dot(this.outward);
      if (reach <= best) return;
      best = reach;
      this.radial.copy(this.candidate);
    });
  }

  private direction(radial: Radial, tilt: number, out: Vector3): void {
    if (radial === 'outward') out.copy(this.outward);
    else if (radial === 'x') out.set(Math.cos(tilt), Math.sin(tilt), 0);
    else out.set(0, 0, radial === 'z' ? 1 : -1);
  }
}
