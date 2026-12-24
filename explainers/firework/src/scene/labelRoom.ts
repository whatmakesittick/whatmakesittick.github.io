import { Vector3 } from 'three';
import type { Rect } from '@core/scene/labelLayout';
import type { SceneShell } from '@core/scene/shell';
import type { AngleId, PackingId, Point } from '../ids';
import { heightAt } from '../model/flight';
import {
  FUSE_PATH,
  OUTER,
  REAL_SIZE,
  SHELL,
  SIDE_TURN,
  STAR_CUT_SCALE,
  starPlace,
  turned,
} from '../model/geometry';
import { isFlat, starList } from '../model/packing';
import { burstRadius } from '../model/reading';
import type { Disc } from './burstRoom';
import type { CloseUpCard } from './closeUpCard';
import { showsPatternUpClose } from './presentLabels';
import type { Picture } from './presentLabels';

type LabelRoomShell = Pick<SceneShell, 'labels' | 'rig' | 'viewport'>;
type CardPlace = Pick<CloseUpCard, 'area' | 'overlays'>;

interface Ball {
  place: Point;
  radius: number;
}

const STRIPS = 16;
const SAME_PX = 1;
const LARGEST_DISC_PX = 125;
const LANDING_PX = 1;
const RIM_TOUCH_MM = 1.5;
const EDGE = { clear: 8, gap: 4 } as const;
const OUT_OF_SIGHT_PX = 1e5;
const EVERYWHERE: Rect = {
  left: -OUT_OF_SIGHT_PX,
  right: OUT_OF_SIGHT_PX,
  top: -OUT_OF_SIGHT_PX,
  bottom: OUT_OF_SIGHT_PX,
};
const LID = { above: 40, height: 80, overhang: 140 } as const;
const STAR = { place: starPlace('wide'), radius: (OUTER.size / 2) * STAR_CUT_SCALE } as const;
const RIM: Ball = { place: [0, 0, 0], radius: SHELL.radius - RIM_TOUCH_MM };
const FUSE: readonly Ball[] = [FUSE_PATH.top, FUSE_PATH.bottom].map((y) => ({
  place: [0, y, 0],
  radius: FUSE_PATH.width / 2,
}));
const NOTHING: readonly Rect[] = [];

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

function boxAround(discs: readonly Disc[]): readonly Rect[] {
  if (discs.length === 0) return NOTHING;
  const left = Math.min(...discs.map(({ x, radius }) => x - radius));
  const right = Math.max(...discs.map(({ x, radius }) => x + radius));
  const top = Math.min(...discs.map(({ y, radius }) => y - radius));
  const bottom = Math.max(...discs.map(({ y, radius }) => y + radius));
  return [{ left, right, top, bottom }];
}

function landingsBeside(area: Rect): readonly Rect[] {
  return [
    { ...area, top: area.top - LANDING_PX, bottom: -OUT_OF_SIGHT_PX },
    { ...area, top: OUT_OF_SIGHT_PX, bottom: area.bottom + LANDING_PX },
  ];
}

function starsBeside(packing: PackingId, angle: AngleId): readonly Ball[] {
  return starList(packing)
    .filter(({ place: [, y] }) => angle === 'side' || y < 0)
    .map(({ place, size }) => ({ place, radius: size / 2 }));
}

function edgesOf(width: number): readonly Rect[] {
  const strip = EDGE.clear - EDGE.gap;
  return [
    { ...EVERYWHERE, right: strip },
    { ...EVERYWHERE, left: width - strip },
    { ...EVERYWHERE, bottom: strip },
  ];
}

function isSame(a: Rect, b: Rect): boolean {
  return (
    Math.max(
      Math.abs(a.left - b.left),
      Math.abs(a.right - b.right),
      Math.abs(a.top - b.top),
      Math.abs(a.bottom - b.bottom),
    ) < SAME_PX
  );
}

export class LabelRoom {
  private readonly shell: LabelRoomShell;
  private readonly card: CardPlace;
  private readonly removeResize: () => void;
  private readonly centre = new Vector3();
  private readonly edge = new Vector3();
  private half = { x: 0, y: 0 };
  private areas = NOTHING;

  constructor(shell: LabelRoomShell, card: CardPlace) {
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
    const areas = picture ? this.areasIn(picture) : NOTHING;
    const { areas: last } = this;
    if (areas.length === last.length && areas.every((area, at) => isSame(area, last[at]))) return;
    this.areas = areas;
    this.shell.labels.setObstacles(areas);
  }

  private areasIn(picture: Picture): readonly Rect[] {
    if (picture.view === 'pair') {
      const edges = edgesOf(2 * this.half.x);
      return this.withLandings([this.card.area, ...this.burstIn(picture), ...edges]);
    }
    if (showsPatternUpClose(picture)) return this.withLandings(this.patternIn(picture));
    return this.starIn(picture);
  }

  private withLandings(areas: readonly Rect[]): readonly Rect[] {
    return [...areas, ...[...areas, ...this.card.overlays].flatMap(landingsBeside)];
  }

  private burstIn({ state: { air, angle, packing, reading } }: Picture): readonly Rect[] {
    const { burst, burstAge: age } = reading;
    if (!age || (angle === 'side' && isFlat(packing))) return NOTHING;
    const { height, shellSpeed } = burst;
    const disc = this.onScreen([0, height, 0], burstRadius(packing, age, { shellSpeed, air }));
    return disc ? discStrips(disc) : NOTHING;
  }

  private patternIn({ state: { angle, packing, reading }, small }: Picture): readonly Rect[] {
    const isTurned = angle === 'side';
    const seen = ({ place, radius }: Ball) => {
      const [x, y, z] = turned(place, isTurned ? SIDE_TURN : 0);
      const height = reading.shell.height + y * REAL_SIZE;
      return this.onScreen([x * REAL_SIZE, height, z * REAL_SIZE], radius * REAL_SIZE) ?? [];
    };
    const fuse = boxAround(FUSE.flatMap(seen));
    if (small && !isTurned) return [...fuse, ...[RIM].flatMap(seen).flatMap(discStrips)];
    if (!isFlat(packing)) return NOTHING;
    const stars = starsBeside(packing, angle).flatMap(seen);
    return [...fuse, ...stars.flatMap((star) => boxAround([star]))];
  }

  private starIn({ view, state, shape }: Picture): readonly Rect[] {
    if (view !== 'starPair' || shape !== 'wide') return NOTHING;
    const [x, y, z] = STAR.place;
    const disc = this.onScreen([x, y + heightAt(state.fuse), z], STAR.radius);
    if (!disc || disc.radius > LARGEST_DISC_PX) return NOTHING;
    return [lidOver(disc), ...discStrips(disc)];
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
