import { Object3D, Vector3 } from 'three';
import { VEHICLE_IDS } from '../ids';
import type { ArmsReading, PartId, VehicleId, VehicleReading } from '../ids';
import { ARMS, BOOSTER, SHIP, TOWER, armAngle } from '../model/layout';
import { PART_INFO } from './partInfo';
import { vehicleAxisPoint } from './pose';

type Radial = 'outward' | 'x' | 'z' | '-z';

interface EdgeSpec {
  height: number;
  reach: number;
  radials: readonly Radial[];
  facing?: boolean;
}

const HULL: readonly Radial[] = ['outward'];
const SIDES: readonly Radial[] = ['z', '-z'];
const FORWARD_FLAP_MIDDLE = (SHIP.forwardFlaps.bottom + SHIP.forwardFlaps.top) / 2;
const HULL_LABEL_HEIGHT = { booster: 0.3, ship: 0.4 } as const;
const SHIELD_LABEL_HEIGHT = 0.6;
const ABOVE_BIAS = 0.5;
const MOVED_SQ = 1e-6;
const SURFACE_CLEARANCE = 0.4;
const BEAM_LABEL_INSET = 1.5;
const BLOCK_LABEL_RISE = 0.6;
const FACING_BIAS = 0.5;
const UP = new Vector3(0, 1, 0);
const ARM_SIDES = [1, -1] as const;
const TOWER_LABEL_Y = 118;
const TOWER_HALF = TOWER.width / 2;
const TOWER_CORNERS: readonly (readonly [number, number])[] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];
type StructurePart = Extract<PartId, 'arms' | 'catchBeams' | 'tower'>;
const STRUCTURE_PARTS: readonly StructurePart[] = ['arms', 'catchBeams', 'tower'];

const EDGE_SPECS: Readonly<Record<VehicleId, Partial<Record<PartId, EdgeSpec>>>> = {
  booster: {
    booster: {
      height: BOOSTER.height * HULL_LABEL_HEIGHT.booster,
      reach: BOOSTER.radius,
      radials: HULL,
    },
    gridFins: {
      height: BOOSTER.finHinge,
      reach: BOOSTER.radius + BOOSTER.finSpan,
      radials: ['x', ...SIDES],
    },
    boosterCatchPoints: {
      height: BOOSTER.catchHeight + BLOCK_LABEL_RISE,
      reach: BOOSTER.catchBlock.outer + SURFACE_CLEARANCE,
      radials: SIDES,
      facing: true,
    },
  },
  ship: {
    ship: { height: SHIP.height * HULL_LABEL_HEIGHT.ship, reach: SHIP.radius, radials: HULL },
    shipFlaps: {
      height: FORWARD_FLAP_MIDDLE,
      reach: SHIP.radius + SHIP.forwardFlaps.span,
      radials: SIDES,
    },
    shipCatchPoints: { height: SHIP.catchHeight, reach: SHIP.fitting.outer, radials: SIDES },
    heatShield: { height: SHIP.height * SHIELD_LABEL_HEIGHT, reach: SHIP.radius, radials: HULL },
    shipEngines: { height: 0, reach: SHIP.radius, radials: HULL },
  },
};

const EDGE_ENTRIES: Readonly<Record<VehicleId, readonly [PartId, EdgeSpec][]>> = {
  booster: Object.entries(EDGE_SPECS.booster) as [PartId, EdgeSpec][],
  ship: Object.entries(EDGE_SPECS.ship) as [PartId, EdgeSpec][],
};

export const EDGE_PARTS: readonly PartId[] = [
  ...[...EDGE_ENTRIES.booster, ...EDGE_ENTRIES.ship].map(([part]) => part),
  ...STRUCTURE_PARTS,
];

function armTips(arms: ArmsReading, drop: number, inset = 0): Vector3[] {
  const angle = armAngle(arms.open);
  const y = arms.beamTop - drop + SURFACE_CLEARANCE;
  const reach = ARMS.length - inset;
  return ARM_SIDES.map(
    (side) =>
      new Vector3(
        ARMS.hingeX + reach * Math.cos(angle),
        y,
        side * (ARMS.hingeZ + reach * Math.sin(angle) + ARMS.width / 2),
      ),
  );
}

const TOWER_EDGES = TOWER_CORNERS.map(
  ([x, z]) => new Vector3(TOWER.centre[0] + x * TOWER_HALF, TOWER_LABEL_Y, z * TOWER_HALF),
);

export class EdgeAnchors {
  readonly anchors = new Map<PartId, Object3D>();
  private readonly axis = new Vector3();
  private readonly outward = new Vector3();
  private readonly forward = new Vector3();
  private readonly across = new Vector3();
  private readonly facing = new Vector3();
  private readonly radial = new Vector3();
  private readonly candidate = new Vector3();
  private readonly point = new Vector3();
  private readonly target = new Vector3();
  private vehicle: VehicleReading | null = null;
  private structures: Record<StructurePart, Vector3[]> = {
    arms: [],
    catchBeams: [],
    tower: TOWER_EDGES,
  };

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

  setArms(arms: ArmsReading): void {
    this.structures.arms = armTips(arms, ARMS.depth / 2);
    this.structures.catchBeams = armTips(arms, 0, BEAM_LABEL_INSET);
  }

  update(camera: Vector3): boolean {
    const structures = this.placeStructures(camera);
    return this.placeVehicle(camera) || structures;
  }

  private placeStructures(camera: Vector3): boolean {
    let moved = false;
    STRUCTURE_PARTS.forEach((part) => {
      const anchor = this.anchors.get(part);
      const outermost = this.outermost(part, this.structures[part], camera);
      if (!anchor || !outermost) return;
      if (anchor.position.distanceToSquared(outermost) > MOVED_SQ) moved = true;
      anchor.position.copy(outermost);
    });
    return moved;
  }

  private outermost(part: PartId, points: readonly Vector3[], camera: Vector3): Vector3 | null {
    if (points.length === 0) return null;
    this.forward.set(0, 0, 0);
    points.forEach((point) => this.forward.add(point));
    this.forward.divideScalar(points.length).sub(camera).normalize();
    this.outward.crossVectors(this.forward, UP).normalize();
    if (PART_INFO[part].side === 'left') this.outward.negate();
    let best = -Infinity;
    let found = points[0];
    points.forEach((point) => {
      this.candidate.subVectors(point, camera);
      const depth = this.candidate.dot(this.forward);
      if (depth <= 0) return;
      const reach = this.candidate.dot(this.outward) / depth;
      if (reach <= best) return;
      best = reach;
      found = point;
    });
    return found;
  }

  private placeVehicle(camera: Vector3): boolean {
    const vehicle = this.vehicle;
    if (!vehicle) return false;
    this.across
      .set(...vehicleAxisPoint(vehicle, 0))
      .sub(camera)
      .cross(UP)
      .normalize();
    this.axis.set(-Math.sin(vehicle.tilt), Math.cos(vehicle.tilt), 0);
    let moved = false;
    EDGE_ENTRIES[vehicle.id].forEach(([part, spec]) => {
      const anchor = this.anchors.get(part);
      if (!anchor) return;
      this.point.set(...vehicleAxisPoint(vehicle, spec.height));
      this.outward.subVectors(camera, this.point).cross(this.axis).negate().normalize();
      const sided = PART_INFO[part].side === 'left' ? -1 : 1;
      if (sided * this.outward.dot(this.across) + ABOVE_BIAS * this.outward.y < 0) {
        this.outward.negate();
      }
      this.facing.subVectors(camera, this.point).normalize();
      if (!spec.facing) this.facing.set(0, 0, 0);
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
      const reach =
        this.candidate.dot(this.outward) + FACING_BIAS * this.candidate.dot(this.facing);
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
