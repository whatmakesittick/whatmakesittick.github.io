import { Vector3 } from 'three';
import type { Box3, PerspectiveCamera } from 'three';
import type { Rect } from '@core/scene/labelLayout';
import type { SceneShell } from '@core/scene/shell';
import type { Ring } from './outline';

type LabelRoomShell = Pick<SceneShell, 'labels' | 'rig' | 'viewport'>;
type Size = Readonly<Record<'width' | 'height', number>>;

export interface Subject {
  readonly box: Box3 | null;
  readonly outline: readonly Ring[];
}

const SAME_PX = 1;
const SIDES = ['left', 'right', 'top', 'bottom'] as const;

function isSame(a: readonly Rect[], b: readonly Rect[]): boolean {
  return (
    a.length === b.length &&
    a.every((rect, index) => SIDES.every((side) => Math.abs(rect[side] - b[index][side]) < SAME_PX))
  );
}

function rectRound(
  points: readonly Vector3[],
  camera: PerspectiveCamera,
  { width, height }: Size,
): readonly Rect[] {
  const seen = points.map((point) => point.project(camera));
  if (seen.some(({ z }) => Math.abs(z) > 1)) return [];
  const across = seen.map(({ x }) => ((x + 1) / 2) * width);
  const down = seen.map(({ y }) => ((1 - y) / 2) * height);
  return [
    {
      left: Math.min(...across),
      right: Math.max(...across),
      top: Math.min(...down),
      bottom: Math.max(...down),
    },
  ];
}

function cornersOf({ min, max }: Box3): readonly Vector3[] {
  return [min.x, max.x].flatMap((x) =>
    [min.y, max.y].flatMap((y) => [min.z, max.z].map((z) => new Vector3(x, y, z))),
  );
}

function edgesOf({ at, radiusM }: Ring, across: Vector3): readonly Vector3[] {
  return [-radiusM, radiusM].map((away) => new Vector3(...at).addScaledVector(across, away));
}

export function rectsOf(
  { box, outline }: Subject,
  camera: PerspectiveCamera,
  size: Size,
): readonly Rect[] {
  const across = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const bands = outline
    .slice(1)
    .flatMap((ring, below) =>
      rectRound([...edgesOf(outline[below], across), ...edgesOf(ring, across)], camera, size),
    );
  return [...bands, ...(box ? rectRound(cornersOf(box), camera, size) : [])];
}

export class LabelRoom {
  private readonly shell: LabelRoomShell;
  private readonly removeResize: () => void;
  private size: Size = { width: 1, height: 1 };
  private areas: readonly Rect[] = [];

  constructor(shell: LabelRoomShell) {
    this.shell = shell;
    this.removeResize = shell.viewport.onResize(({ width, height }) => {
      this.size = { width, height };
    });
  }

  keepClear(subject: Subject): void {
    const { labels, rig } = this.shell;
    const areas = rectsOf(subject, rig.camera, this.size);
    if (isSame(areas, this.areas)) return;
    this.areas = areas;
    labels.setObstacles(areas);
  }

  dispose(): void {
    this.removeResize();
  }
}
