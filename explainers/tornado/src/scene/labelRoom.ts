import { Vector3 } from 'three';
import type { Box3, PerspectiveCamera } from 'three';
import type { Rect } from '@core/scene/labelLayout';
import type { SceneShell } from '@core/scene/shell';
import type { Ring } from './outline';

type LabelRoomShell = Pick<SceneShell, 'labels' | 'rig' | 'viewport'>;
type Size = Readonly<Record<'width' | 'height', number>>;

export type Line = readonly [from: Vector3, to: Vector3];

export interface Subject {
  readonly box: Box3 | null;
  readonly outline: readonly Ring[];
  readonly dots: readonly Vector3[];
  readonly lines: readonly Line[];
}

const SAME_PX = 1;
const DOT_PX = 7;
const ROUND_POINTS = 12;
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

function pointsOf({ at: [x, y, z], radiusM, seenFrom }: Ring, across: Vector3): readonly Vector3[] {
  if (seenFrom === 'side')
    return [-radiusM, radiusM].map((away) => new Vector3(x, y, z).addScaledVector(across, away));
  return Array.from({ length: ROUND_POINTS }, (_, point) => {
    const turn = (point / ROUND_POINTS) * 2 * Math.PI;
    return new Vector3(x + Math.cos(turn) * radiusM, y, z + Math.sin(turn) * radiusM);
  });
}

function roundDot(rect: Rect): Rect {
  return {
    left: rect.left - DOT_PX,
    right: rect.right + DOT_PX,
    top: rect.top - DOT_PX,
    bottom: rect.bottom + DOT_PX,
  };
}

export function rectsOf(
  { box, outline, dots, lines }: Subject,
  camera: PerspectiveCamera,
  size: Size,
): readonly Rect[] {
  const across = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const bands = outline
    .slice(1)
    .flatMap((ring, below) =>
      rectRound([...pointsOf(outline[below], across), ...pointsOf(ring, across)], camera, size),
    );
  return [
    ...bands,
    ...(box ? rectRound(cornersOf(box), camera, size) : []),
    ...dots.flatMap((dot) => rectRound([dot.clone()], camera, size)).map(roundDot),
    ...lines
      .flatMap((line) =>
        rectRound(
          line.map((end) => end.clone()),
          camera,
          size,
        ),
      )
      .map(roundDot),
  ];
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
