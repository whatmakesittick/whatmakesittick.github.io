import { Vector3 } from 'three';
import type { Camera, Object3D } from 'three';
import type { Rect } from '@core/scene/labelLayout';
import type { LabelLayer } from '@core/scene/labels';
import { isShown } from '@core/scene/parts';
import type { Viewport } from '@core/scene/viewport';
import type { AssemblyState, Direction, SkyReading } from '../ids';
import { EARTH_RADIUS_KM, MOON_RADIUS_KM, dot, slerp } from '../model';
import { FAR } from './constants';

const DOT_HALF_PX = 5;
const MOVE_TOLERANCE_PX = 1;
const UPRIGHT_SCALE = 5;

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
    return this.around(this.point.setFromMatrixPosition(anchor.matrixWorld), DOT_HALF_PX, camera);
  }

  private earthOf({ sky }: SeenSky, camera: Camera): Rect[] {
    const wide = Math.tan(Math.asin(EARTH_RADIUS_KM / sky.radiusKm));
    const half = (wide * camera.projectionMatrix.elements[UPRIGHT_SCALE] * this.size.height) / 2;
    return [sky.earth, settingPlace(sky)].flatMap((direction) =>
      this.around(this.point.set(...direction).multiplyScalar(FAR.m), half, camera),
    );
  }

  private around(point: Vector3, half: number, camera: Camera): Rect[] {
    const { x, y, z } = point.project(camera);
    if (Math.abs(z) > 1) return [];
    const across = ((x + 1) / 2) * this.size.width;
    const down = ((1 - y) / 2) * this.size.height;
    return [{ left: across - half, right: across + half, top: down - half, bottom: down + half }];
  }
}
