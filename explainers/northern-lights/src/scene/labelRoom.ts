import { Vector3 } from 'three';
import type { Camera, Object3D } from 'three';
import type { Rect } from '@core/scene/labelLayout';
import type { LabelLayer } from '@core/scene/labels';
import { isShown } from '@core/scene/parts';
import type { Viewport } from '@core/scene/viewport';
import { isOpenMark } from './openMarks';
import { standsStill } from './partInfo';

const DOT_HALF_PX = 5;
const OPEN_MARK_HALF_PX = 10;
const MOVE_TOLERANCE_PX = 1;
const ROOF = { within: 40, reach: 60, high: 100 } as const;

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

function roofOver(across: number, down: number): Rect[] {
  if (down < 0 || down > ROOF.within) return [];
  return [{ left: across - ROOF.reach, right: across + ROOF.reach, top: -ROOF.high, bottom: 0 }];
}

export class LabelRoom {
  private readonly labels: RoomLabels;
  private readonly stopSizing: () => void;
  private readonly point = new Vector3();
  private size = { width: 1, height: 1 };
  private dots: readonly Rect[] = [];

  constructor(labels: RoomLabels, viewport: Pick<Viewport, 'onResize'>) {
    this.labels = labels;
    this.stopSizing = viewport.onResize((size) => {
      this.size = size;
    });
  }

  update(camera: Camera): void {
    const wanted = this.labels.wanted();
    const dots = [...this.labels.anchors()]
      .filter(([id, anchor]) => standsStill(id) && this.isSeen(id, anchor, wanted))
      .flatMap(([id, anchor]) => this.dotOf(id, anchor, camera));
    if (sameRects(dots, this.dots)) return;
    this.dots = dots;
    this.labels.setObstacles(dots);
  }

  dispose(): void {
    this.stopSizing();
  }

  private isSeen(id: string, anchor: Object3D, wanted: ReadonlySet<string>): boolean {
    return wanted.has(id) && !this.labels.isOccluded(id) && isShown(anchor);
  }

  private dotOf(id: string, anchor: Object3D, camera: Camera): Rect[] {
    const { x, y, z } = this.point.setFromMatrixPosition(anchor.matrixWorld).project(camera);
    if (Math.abs(z) > 1) return [];
    const half = isOpenMark(id) ? OPEN_MARK_HALF_PX : DOT_HALF_PX;
    const across = ((x + 1) / 2) * this.size.width;
    const down = ((1 - y) / 2) * this.size.height;
    return [
      { left: across - half, right: across + half, top: down - half, bottom: down + half },
      ...roofOver(across, down),
    ];
  }
}
