import { Vector3 } from 'three';
import type { Camera, Object3D } from 'three';
import { MAX_SHIFT_PX, TEXT_OFFSET_PX, TEXT_RISE_PX } from '@core/scene/labelLayout';
import type { Point, Rect } from '@core/scene/labelLayout';
import type { LabelLayer } from '@core/scene/labels';
import { isShown } from '@core/scene/parts';
import type { Viewport } from '@core/scene/viewport';
import type { AssemblyState, Direction, SkyReading } from '../ids';
import { EARTH_RADIUS_KM, MOON_RADIUS_KM, dot, slerp } from '../model';
import { FAR } from './constants';

const DOT_HALF_PX = 5;
const MOVE_TOLERANCE_PX = 1;
const UPRIGHT_SCALE = 5;
const RIM_REACH_PX = MAX_SHIFT_PX + 2 * TEXT_RISE_PX;
const RIM_DEPTH_PX = 2 * TEXT_OFFSET_PX;

type SeenSky = Pick<AssemblyState, 'view' | 'sky'>;

export type RoomLabels = Pick<LabelLayer, 'anchors' | 'wanted' | 'isOccluded' | 'setObstacles'>;

function sameRects(a: readonly Rect[], b: readonly Rect[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      ({ left, top }, index) =>
        Math.abs(left - b[index].left) <= MOVE_TOLERANCE_PX &&
        Math.abs(top - b[index].top) <= MOVE_TOLERANCE_PX,
    )
  );
}

function square({ x, y }: Point, half: number): Rect {
  return { left: x - half, right: x + half, top: y - half, bottom: y + half };
}

function settingPlace({ earth, moon, moonKm }: SkyReading): Direction {
  const apart = Math.acos(Math.min(1, dot(moon, earth)));
  const rim = Math.asin(MOON_RADIUS_KM / moonKm);
  return apart > rim ? slerp(moon, earth, rim / apart) : earth;
}

export class LabelRoom {
  private readonly labels: RoomLabels;
  private readonly stopSizing: () => void;
  private readonly point = new Vector3();
  private size = { width: 1, height: 1 };
  private areas: readonly Rect[] = [];

  constructor(labels: RoomLabels, viewport: Pick<Viewport, 'onResize'>) {
    this.labels = labels;
    this.stopSizing = viewport.onResize((size) => {
      this.size = size;
    });
  }

  update(camera: Camera, seen?: SeenSky): void {
    const wanted = this.labels.wanted();
    const besideMoon = seen?.view === 'moon' && wanted.has('earth');
    const dots = [...this.labels.anchors()]
      .filter(([id, anchor]) => wanted.has(id) && !this.labels.isOccluded(id) && isShown(anchor))
      .flatMap(([, anchor]) => this.dotOf(anchor, camera));
    const areas = besideMoon ? [...dots, ...this.earthOf(seen, camera)] : dots;
    if (sameRects(areas, this.areas)) return;
    this.areas = areas;
    this.labels.setObstacles(areas);
  }

  dispose(): void {
    this.stopSizing();
  }

  private dotOf(anchor: Object3D, camera: Camera): Rect[] {
    const at = this.onStage(this.point.setFromMatrixPosition(anchor.matrixWorld), camera);
    return at ? [square(at, DOT_HALF_PX)] : [];
  }

  private earthOf({ sky }: SeenSky, camera: Camera): Rect[] {
    const earth = this.onStage(this.far(sky.earth), camera);
    const rim = this.onStage(this.far(settingPlace(sky)), camera);
    if (!earth || !rim) return [];
    const wide = Math.tan(Math.asin(EARTH_RADIUS_KM / sky.radiusKm));
    const half = (wide * camera.projectionMatrix.elements[UPRIGHT_SCALE] * this.size.height) / 2;
    return [
      square(earth, half),
      { ...square(rim, RIM_REACH_PX), left: rim.x - RIM_DEPTH_PX, right: rim.x },
    ];
  }

  private far(direction: Direction): Vector3 {
    return this.point.set(...direction).multiplyScalar(FAR.m);
  }

  private onStage(point: Vector3, camera: Camera): Point | undefined {
    const { x, y, z } = point.project(camera);
    if (Math.abs(z) > 1) return undefined;
    return { x: ((x + 1) / 2) * this.size.width, y: ((1 - y) / 2) * this.size.height };
  }
}
