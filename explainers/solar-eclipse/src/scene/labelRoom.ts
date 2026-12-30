import { Vector3 } from 'three';
import type { Camera, Object3D } from 'three';
import { toRadians } from '@core/math';
import type { Point, Rect } from '@core/scene/labelLayout';
import type { LabelLayer } from '@core/scene/labels';
import { isShown } from '@core/scene/parts';
import type { Viewport } from '@core/scene/viewport';
import type { AssemblyState, GroundReading, SpaceReading } from '../ids';
import { EARTH_KM, STANDPOINT } from '../model';
import { isOpenMark } from './openMarks';
import { azel, vectorOf } from './stage';

const DOT_HALF_PX = 5;
const OPEN_MARK_HALF_PX = 10;
const MOVE_TOLERANCE_PX = 1;
const SPOT_MARGIN_PX = 6;
const SUN_MARGIN_PX = 4;
const SUN_HALF_DEG = 0.266;
const UPRIGHT_SCALE = 5;

export type RoomLabels = Pick<LabelLayer, 'anchors' | 'wanted' | 'isOccluded' | 'setObstacles'>;

function sameRects(a: readonly Rect[], b: readonly Rect[]): boolean {
  return (
    a.length === b.length &&
    a.every((rect, index) =>
      (['left', 'right', 'top', 'bottom'] as const).every(
        (side) => Math.abs(rect[side] - b[index][side]) <= MOVE_TOLERANCE_PX,
      ),
    )
  );
}

function square({ x, y }: Point, half: number): Rect {
  return { left: x - half, right: x + half, top: y - half, bottom: y + half };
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

  update(camera: Camera, seen?: AssemblyState): void {
    const wanted = this.labels.wanted();
    const dots = [...this.labels.anchors()]
      .filter(([id, anchor]) => wanted.has(id) && !this.labels.isOccluded(id) && isShown(anchor))
      .flatMap(([id, anchor]) => this.dotOf(anchor, camera, isOpenMark(id)));
    const areas = [...dots, ...this.darkOf(camera, seen)];
    if (sameRects(areas, this.areas)) return;
    this.areas = areas;
    this.labels.setObstacles(areas);
  }

  dispose(): void {
    this.stopSizing();
  }

  private dotOf(anchor: Object3D, camera: Camera, open: boolean): Rect[] {
    const at = this.onStage(this.point.setFromMatrixPosition(anchor.matrixWorld), camera);
    return at ? [square(at, open ? OPEN_MARK_HALF_PX : DOT_HALF_PX)] : [];
  }

  private darkOf(camera: Camera, seen: AssemblyState | undefined): Rect[] {
    if (seen?.space) return this.spotOn(camera, seen.space);
    if (seen?.ground && seen.view === 'horizon') return this.sunOver(camera, seen.ground);
    if (seen?.view !== 'crown') return [];
    return this.disc(camera, new Vector3(), 1, SUN_MARGIN_PX);
  }

  private spotOn(camera: Camera, { spot, months }: SpaceReading): Rect[] {
    if (!spot?.dark || months) return [];
    return this.disc(camera, vectorOf(spot.at), spot.widthKm / 2 / EARTH_KM, SPOT_MARGIN_PX);
  }

  private sunOver(camera: Camera, { look }: GroundReading): Rect[] {
    const far = azel(look.azimuthDeg, look.altitudeDeg).multiplyScalar(1000);
    far.y += STANDPOINT.eyeM;
    const radius = 1000 * Math.tan(toRadians(SUN_HALF_DEG * STANDPOINT.sunEnlarged));
    return this.disc(camera, far, radius, SUN_MARGIN_PX);
  }

  private disc(camera: Camera, middle: Vector3, radius: number, margin: number): Rect[] {
    const away = middle.distanceTo(camera.position);
    const at = this.onStage(this.point.copy(middle), camera);
    if (!at) return [];
    const scale = (camera.projectionMatrix.elements[UPRIGHT_SCALE] * this.size.height) / 2;
    return [square(at, (radius / away) * scale + margin)];
  }

  private onStage(point: Vector3, camera: Camera): Point | undefined {
    const { x, y, z } = point.project(camera);
    if (Math.abs(z) > 1) return undefined;
    return { x: ((x + 1) / 2) * this.size.width, y: ((1 - y) / 2) * this.size.height };
  }
}
