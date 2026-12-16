import { Vector3 } from 'three';
import type { Camera } from 'three';
import type { Rect } from '@core/scene/labelLayout';
import type { LabelLayer } from '@core/scene/labels';
import type { LabelPolicy } from '@core/scene/presetBinder';
import { BOOSTER_PART_IDS, SHIP_PART_IDS } from '../ids';
import type { AssemblyState, PartId, VehicleId, VehicleReading } from '../ids';
import { BOOSTER, SHIP, VEHICLE_HEIGHT } from '../model';
import { vehicleAxisPoint } from './pose';

const VEHICLE_PARTS: Readonly<Record<VehicleId, ReadonlySet<string>>> = {
  booster: new Set<PartId>(BOOSTER_PART_IDS),
  ship: new Set<PartId>(SHIP_PART_IDS),
};

const NONE: ReadonlySet<string> = new Set();
const PHONE_STAGE_WIDTH_PX = 600;
const LABEL_LIMIT = { phone: 3, desktop: 4 } as const;
const HULL_SEGMENTS = 24;
const SAME_PX = 1;
const HULL_RADIUS: Readonly<Record<VehicleId, number>> = {
  booster: BOOSTER.radius,
  ship: SHIP.radius,
};

interface StageSize {
  width: number;
  height: number;
}

interface HullPoint {
  x: number;
  y: number;
  r: number;
}

export function isPhoneStage(stageWidth: number): boolean {
  return stageWidth < PHONE_STAGE_WIDTH_PX;
}

export function labelLimit(stageWidth: number): number {
  return isPhoneStage(stageWidth) ? LABEL_LIMIT.phone : LABEL_LIMIT.desktop;
}

function sameRects(a: readonly Rect[], b: readonly Rect[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (rect, index) =>
        Math.abs(rect.left - b[index].left) <= SAME_PX &&
        Math.abs(rect.right - b[index].right) <= SAME_PX &&
        Math.abs(rect.top - b[index].top) <= SAME_PX &&
        Math.abs(rect.bottom - b[index].bottom) <= SAME_PX,
    )
  );
}

export class HullRoom {
  private readonly labels: Pick<LabelLayer, 'setObstacles'>;
  private readonly axis = new Vector3();
  private readonly edge = new Vector3();
  private readonly right = new Vector3();
  private rects: readonly Rect[] = [];

  constructor(labels: Pick<LabelLayer, 'setObstacles'>) {
    this.labels = labels;
  }

  update(vehicle: VehicleReading | null, camera: Camera, stage: StageSize): void {
    const rects = vehicle?.visible ? this.hull(vehicle, camera, stage) : [];
    if (sameRects(rects, this.rects)) return;
    this.rects = rects;
    this.labels.setObstacles(rects);
  }

  private hull(vehicle: VehicleReading, camera: Camera, stage: StageSize): Rect[] {
    const step = VEHICLE_HEIGHT[vehicle.id] / HULL_SEGMENTS;
    this.right.setFromMatrixColumn(camera.matrixWorld, 0);
    const points = Array.from({ length: HULL_SEGMENTS + 1 }, (_, index) =>
      this.project(vehicle, index * step, camera, stage),
    );
    return points.slice(1).flatMap((end, index) => {
      const start = points[index];
      if (!start || !end) return [];
      const r = Math.max(start.r, end.r);
      return [
        {
          left: Math.min(start.x, end.x) - r,
          right: Math.max(start.x, end.x) + r,
          top: Math.min(start.y, end.y) - r,
          bottom: Math.max(start.y, end.y) + r,
        },
      ];
    });
  }

  private project(
    vehicle: VehicleReading,
    above: number,
    camera: Camera,
    stage: StageSize,
  ): HullPoint | null {
    this.axis.set(...vehicleAxisPoint(vehicle, above));
    this.edge.copy(this.axis).addScaledVector(this.right, HULL_RADIUS[vehicle.id]).project(camera);
    this.axis.project(camera);
    if (this.axis.z > 1) return null;
    const half = { x: stage.width / 2, y: stage.height / 2 };
    return {
      x: (this.axis.x + 1) * half.x,
      y: (1 - this.axis.y) * half.y,
      r: Math.hypot((this.edge.x - this.axis.x) * half.x, (this.edge.y - this.axis.y) * half.y),
    };
  }
}

function shownVehicle({ run }: AssemblyState): VehicleId | null {
  return run.vehicle.visible ? run.vehicle.id : null;
}

export class RunLabels implements LabelPolicy {
  private readonly policy: LabelPolicy;
  private wanted: ReadonlySet<string> = NONE;
  private pinned: ReadonlySet<string> = NONE;
  private vehicle: VehicleId | null = null;
  private limit: number = LABEL_LIMIT.desktop;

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

  setLimit(limit: number): void {
    if (limit === this.limit) return;
    this.limit = limit;
    this.publish();
  }

  private hidden(id: string): boolean {
    return (Object.keys(VEHICLE_PARTS) as VehicleId[]).some(
      (vehicle) => vehicle !== this.vehicle && VEHICLE_PARTS[vehicle].has(id),
    );
  }

  private keep(ids: ReadonlySet<string>): ReadonlySet<string> {
    return new Set([...ids].filter((id) => !this.hidden(id)).slice(0, this.limit));
  }

  private publish(): void {
    this.policy.setWanted(this.keep(this.wanted), this.keep(this.pinned));
  }
}
