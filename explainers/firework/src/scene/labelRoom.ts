import { Vector3 } from 'three';
import type { Rect } from '@core/scene/labelLayout';
import type { SceneShell } from '@core/scene/shell';
import type { CameraView, Point } from '../ids';
import { heightAt } from '../model/flight';
import { OUTER, SHELL, STAR_CUT_SCALE, pairPlace, starPlace } from '../model/geometry';
import type { Picture } from './presentLabels';

type LabelRoomShell = Pick<SceneShell, 'labels' | 'rig' | 'viewport'>;

interface Ball {
  place: Point;
  radius: number;
  lid: boolean;
}

export interface Disc {
  x: number;
  y: number;
  radius: number;
  lid: boolean;
}

const STRIPS = 16;
const SAME_PX = 1;
const LARGEST_DISC_PX = 125;
const LID = { above: 40, height: 80, overhang: 140 } as const;
const PLACES: Partial<Record<CameraView, Ball>> = {
  pair: { place: pairPlace('wide'), radius: SHELL.radius, lid: false },
  starPair: { place: starPlace('wide'), radius: (OUTER.size / 2) * STAR_CUT_SCALE, lid: true },
};

function lidOver({ x, y, radius }: Disc): Rect {
  const bottom = y - radius - LID.above;
  const half = radius + LID.overhang;
  return { left: x - half, right: x + half, top: bottom - LID.height, bottom };
}

function discStrips({ x, y, radius }: Disc): readonly Rect[] {
  const height = (2 * radius) / STRIPS;
  return Array.from({ length: STRIPS }, (_, index) => {
    const top = y - radius + index * height;
    const bottom = top + height;
    const away = Math.max(top - y, y - bottom, 0);
    const half = Math.sqrt(radius ** 2 - away ** 2);
    return { left: x - half, right: x + half, top, bottom };
  });
}

export function drawnAreas(disc: Disc): readonly Rect[] {
  return disc.lid ? [lidOver(disc), ...discStrips(disc)] : discStrips(disc);
}

function sameDisc(a: Disc | null, b: Disc | null): boolean {
  if (!a || !b) return a === b;
  return (
    Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.radius - b.radius)) < SAME_PX
  );
}

export class LabelRoom {
  private readonly shell: LabelRoomShell;
  private readonly removeResize: () => void;
  private readonly centre = new Vector3();
  private readonly edge = new Vector3();
  private half = { x: 0, y: 0 };
  private disc: Disc | null = null;

  constructor(shell: LabelRoomShell) {
    this.shell = shell;
    this.removeResize = shell.viewport.onResize(({ width, height }) => {
      this.half = { x: width / 2, y: height / 2 };
    });
  }

  dispose(): void {
    this.removeResize();
  }

  keepClear(picture: Picture | null): void {
    const disc = picture && this.discIn(picture);
    if (sameDisc(disc, this.disc)) return;
    this.disc = disc;
    this.shell.labels.setObstacles(disc ? drawnAreas(disc) : []);
  }

  private discIn({ view, state, shape }: Picture): Disc | null {
    const ball = shape === 'wide' ? PLACES[view] : undefined;
    if (!ball) return null;
    const { half } = this;
    const { camera } = this.shell.rig;
    const [x, y, z] = ball.place;
    this.centre.set(x, y + heightAt(state.fuse), z);
    this.edge
      .setFromMatrixColumn(camera.matrixWorld, 0)
      .multiplyScalar(ball.radius)
      .add(this.centre)
      .project(camera);
    this.centre.project(camera);
    const radius = Math.hypot(
      (this.edge.x - this.centre.x) * half.x,
      (this.edge.y - this.centre.y) * half.y,
    );
    if (this.centre.z > 1 || radius > LARGEST_DISC_PX) return null;
    return {
      x: (this.centre.x + 1) * half.x,
      y: (1 - this.centre.y) * half.y,
      radius,
      lid: ball.lid,
    };
  }
}
