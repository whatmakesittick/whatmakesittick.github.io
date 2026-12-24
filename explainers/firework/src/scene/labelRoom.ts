import { Vector3 } from 'three';
import type { Rect } from '@core/scene/labelLayout';
import type { SceneShell } from '@core/scene/shell';
import type { Point } from '../ids';
import { heightAt } from '../model/flight';
import { OUTER, STAR_CUT_SCALE, starPlace } from '../model/geometry';
import { isFlat } from '../model/packing';
import type { Disc } from './burstRoom';
import type { CloseUpCard } from './closeUpCard';
import type { Picture } from './presentLabels';

type LabelRoomShell = Pick<SceneShell, 'labels' | 'rig' | 'viewport'>;

const STRIPS = 16;
const SAME_PX = 1;
const LARGEST_DISC_PX = 125;
const LID = { above: 40, height: 80, overhang: 140 } as const;
const STAR = { place: starPlace('wide'), radius: (OUTER.size / 2) * STAR_CUT_SCALE } as const;

function lidOver({ x, y, radius }: Disc): Rect {
  const bottom = y - radius - LID.above;
  const half = radius + LID.overhang;
  return { left: x - half, right: x + half, top: bottom - LID.height, bottom };
}

export function discStrips({ x, y, radius }: Disc): readonly Rect[] {
  const height = (2 * radius) / STRIPS;
  return Array.from({ length: STRIPS }, (_, index) => {
    const top = y - radius + index * height;
    const bottom = top + height;
    const away = Math.max(top - y, y - bottom, 0);
    const half = Math.sqrt(radius ** 2 - away ** 2);
    return { left: x - half, right: x + half, top, bottom };
  });
}

function sameDisc(a: Disc | null, b: Disc | null): boolean {
  if (!a || !b) return a === b;
  return (
    Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.radius - b.radius)) < SAME_PX
  );
}

export class LabelRoom {
  private readonly shell: LabelRoomShell;
  private readonly card: Pick<CloseUpCard, 'area'>;
  private readonly removeResize: () => void;
  private readonly centre = new Vector3();
  private readonly edge = new Vector3();
  private half = { x: 0, y: 0 };
  private disc: Disc | null = null;
  private cardArea: Rect | null = null;

  constructor(shell: LabelRoomShell, card: Pick<CloseUpCard, 'area'>) {
    this.shell = shell;
    this.card = card;
    this.removeResize = shell.viewport.onResize(({ width, height }) => {
      this.half = { x: width / 2, y: height / 2 };
    });
  }

  dispose(): void {
    this.removeResize();
  }

  keepClear(picture: Picture | null): void {
    const besideCard = picture?.view === 'pair';
    const cardArea = besideCard ? this.card.area : null;
    const disc = picture && (besideCard ? this.burstIn(picture) : this.starIn(picture));
    if (sameDisc(disc, this.disc) && cardArea === this.cardArea) return;
    this.disc = disc;
    this.cardArea = cardArea;
    this.shell.labels.setObstacles([
      ...(cardArea ? [cardArea] : []),
      ...(disc && !besideCard ? [lidOver(disc)] : []),
      ...(disc ? discStrips(disc) : []),
    ]);
  }

  private burstIn({ state: { angle, packing, reading } }: Picture): Disc | null {
    const { width, height } = reading.burst;
    if (width === 0 || (angle === 'side' && isFlat(packing))) return null;
    return this.onScreen([0, height, 0], width / 2);
  }

  private starIn({ view, state, shape }: Picture): Disc | null {
    if (view !== 'starPair' || shape !== 'wide') return null;
    const [x, y, z] = STAR.place;
    const disc = this.onScreen([x, y + heightAt(state.fuse), z], STAR.radius);
    return disc && disc.radius <= LARGEST_DISC_PX ? disc : null;
  }

  private onScreen(centre: Point, size: number): Disc | null {
    const { half } = this;
    const { camera } = this.shell.rig;
    this.centre.set(...centre);
    this.edge
      .setFromMatrixColumn(camera.matrixWorld, 0)
      .multiplyScalar(size)
      .add(this.centre)
      .project(camera);
    this.centre.project(camera);
    if (this.centre.z > 1) return null;
    const radius = Math.hypot(
      (this.edge.x - this.centre.x) * half.x,
      (this.edge.y - this.centre.y) * half.y,
    );
    return { x: (this.centre.x + 1) * half.x, y: (1 - this.centre.y) * half.y, radius };
  }
}
