import type { Vector3 } from 'three';
import type { PerspectiveCamera } from 'three';
import type { Rect } from '@core/scene/labelLayout';
import type { SceneShell } from '@core/scene/shell';

type LabelRoomShell = Pick<SceneShell, 'labels' | 'rig' | 'viewport'>;

export interface Cover {
  readonly at: Vector3;
  readonly radius: number;
  readonly aroundPx: Rect;
}

const SAME_PX = 1;

function isSame(a: Rect, b: Rect): boolean {
  return (['left', 'right', 'top', 'bottom'] as const).every(
    (side) => Math.abs(a[side] - b[side]) < SAME_PX,
  );
}

export function rectOf(
  { at, radius, aroundPx }: Cover,
  camera: PerspectiveCamera,
  { width, height }: Readonly<Record<'width' | 'height', number>>,
): Rect {
  const seen = at.clone().applyMatrix4(camera.matrixWorldInverse);
  const px = ((radius / -seen.z) * camera.projectionMatrix.elements[5] * height) / 2;
  const { x, y } = seen.applyMatrix4(camera.projectionMatrix);
  const [across, down] = [((x + 1) / 2) * width, ((1 - y) / 2) * height];
  return {
    left: across - px + aroundPx.left,
    right: across + px + aroundPx.right,
    top: down - px + aroundPx.top,
    bottom: down + px + aroundPx.bottom,
  };
}

export class LabelRoom {
  private readonly shell: LabelRoomShell;
  private readonly removeResize: () => void;
  private size = { width: 1, height: 1 };
  private areas: readonly Rect[] = [];

  constructor(shell: LabelRoomShell) {
    this.shell = shell;
    this.removeResize = shell.viewport.onResize(({ width, height }) => {
      this.size = { width, height };
    });
  }

  keepClear(covers: readonly Cover[]): void {
    const { labels, rig } = this.shell;
    const areas = covers.map((cover) => rectOf(cover, rig.camera, this.size));
    const last = this.areas;
    if (areas.length === last.length && areas.every((area, at) => isSame(area, last[at]))) return;
    this.areas = areas;
    labels.setObstacles(areas);
  }

  dispose(): void {
    this.removeResize();
  }
}
