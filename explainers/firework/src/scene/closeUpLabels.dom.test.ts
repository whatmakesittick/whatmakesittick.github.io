import { Vector3 } from 'three';
import type { PerspectiveCamera } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { lerp } from '@core/math';
import { TEXT_OFFSET_PX, TEXT_RISE_PX, layoutLabels } from '@core/scene/labelLayout';
import type { LabelBox, Placements, Rect } from '@core/scene/labelLayout';
import { framingSlopes } from '@core/scene/lens';
import type { ViewportSize } from '@core/scene/lens';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import type { SceneShell } from '@core/scene/shell';
import { createSceneTextures } from '@core/scene/textures';
import { ANGLE_IDS, LABEL_PRIORITY, PACKING_IDS } from '../ids';
import type { AngleId, PackingId, PartId, Point } from '../ids';
import { FUSE_PATH, REAL_SIZE, SHELL, isFlat, isLinedWithStars, starList } from '../model';
import { areaShape } from '../model/shots';
import { PRESETS, createAssemblyState, createFireworkStore } from '../state';
import type { Assembly } from './assembly';
import { viewPose } from './cameraViews';
import { composeFirework } from './fireworkAssembly';
import { starsInCut } from './geometry/packed';
import { LabelRoom } from './labelRoom';
import { PART_INFO } from './partInfo';
import { isSmall, partsInPicture } from './presentLabels';
import type { Picture } from './presentLabels';
import { EVERY_STAGE, SLOPE, cameraAt, controlsOn, toPixels } from './stages.testkit';

const EASED_S = 2;
const LABEL_HEIGHT_PX = 24;
const TOUCH_PX = 1;
const DOT_PX = 4;
const RIM_POINTS = 72;
const FUSE_POINTS = 30;
const NO_CARD: Rect = { left: 0, right: 0, top: 0, bottom: 0 };
const TEXT_WIDTHS: readonly Partial<Record<PartId, number>>[] = [
  { stars: 65, sheet: 121, casing: 132, burstCharge: 131 },
  { stars: 31, sheet: 44, casing: 44, burstCharge: 44 },
];

type Pixels = readonly [x: number, y: number];

interface Named {
  id: PartId;
  hidden: boolean;
  dot: Pixels;
  text: Rect;
}

interface CloseUp {
  labels: readonly Named[];
  stars: readonly { at: Pixels; radius: number }[];
  fuse: readonly Pixels[];
  rim: readonly Pixels[];
}

let assembly: Assembly;

function pictureOf(packing: PackingId, angle: AngleId, size: ViewportSize): Picture {
  const store = createFireworkStore();
  store.getState().applyPreset('pattern');
  store.setState({ phase: PRESETS.pattern.startAt, packing, angle });
  const shape = areaShape(framingSlopes(size, SLOPE));
  return {
    view: 'ride',
    state: createAssemblyState(store.getState()),
    shape,
    small: isSmall(size),
  };
}

function obstaclesOn(picture: Picture, camera: PerspectiveCamera, size: ViewportSize) {
  const setObstacles = vi.fn<(areas: readonly Rect[]) => void>();
  const onResize = (listener: (size: ViewportSize) => void) => {
    listener(size);
    return () => {};
  };
  const shell = { labels: { setObstacles }, rig: { camera }, viewport: { onResize } };
  const card = { area: NO_CARD, overlays: controlsOn(size) };
  new LabelRoom(shell as unknown as SceneShell, card).keepClear(picture);
  return setObstacles.mock.lastCall?.[0] ?? [];
}

function textOf({ anchor, width, height }: LabelBox, side: string, shift: number): Rect {
  const left = side === 'right' ? anchor.x + TEXT_OFFSET_PX : anchor.x - TEXT_OFFSET_PX - width;
  const top = anchor.y - TEXT_RISE_PX + shift - height / 2;
  return { left, right: left + width, top, bottom: top + height };
}

function closeUp(
  picture: Picture,
  size: ViewportSize,
  widths: Partial<Record<PartId, number>>,
  previous: Placements,
): CloseUp & { placements: Placements } {
  assembly.setState(picture.state);
  assembly.show('ride', picture.shape);
  assembly.update(EASED_S);
  assembly.root.updateMatrixWorld(true);
  const pose = viewPose('ride', (id) => assembly.region(id), framingSlopes(size, SLOPE));
  const camera = cameraAt(size, pose);
  const anchors = assembly.labelAnchors();
  const shell = anchors.get('casing')?.parent;
  const inShell = ([x, y, z]: Point) => shell?.localToWorld(new Vector3(x, y, z)) as Vector3;
  const across = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const named = partsInPicture(picture).filter((id) => PRESETS.pattern.labels.includes(id));
  const boxes = named.map((id): LabelBox => {
    const place = anchors.get(id)?.getWorldPosition(new Vector3()) as Vector3;
    const [x, y] = toPixels(place, camera, size);
    const width = widths[id] ?? Number.NaN;
    const { side: preferred } = PART_INFO[id];
    const rank = LABEL_PRIORITY.indexOf(id);
    return { id, anchor: { x, y }, width, height: LABEL_HEIGHT_PX, preferred, rank };
  });
  const keepOut = [...controlsOn(size), ...obstaclesOn(picture, camera, size)];
  const { width, height, safe } = size;
  const placements = layoutLabels(
    boxes,
    { width, height, bottomInset: safe.bottom, keepOut },
    previous,
  );
  return {
    placements,
    labels: boxes.map((box) => {
      const { side, shift, hidden = false } = placements.get(box.id) ?? { side: '', shift: 0 };
      const { x, y } = box.anchor;
      return { id: box.id as PartId, hidden, dot: [x, y], text: textOf(box, side, shift) };
    }),
    stars: starsInCut(starList(picture.state.packing)).map(({ place, size: wide }) => {
      const centre = inShell(place);
      const at = toPixels(centre, camera, size);
      const [edge] = toPixels(
        centre.clone().addScaledVector(across, (wide / 2) * REAL_SIZE),
        camera,
        size,
      );
      return { at, radius: edge - at[0] };
    }),
    fuse: Array.from({ length: FUSE_POINTS + 1 }, (_, index) => {
      const y = lerp(FUSE_PATH.bottom, FUSE_PATH.top, index / FUSE_POINTS);
      return toPixels(inShell([0, y, 0]), camera, size);
    }),
    rim: Array.from({ length: RIM_POINTS }, (_, index) => {
      const turn = (index / RIM_POINTS) * 2 * Math.PI;
      const place: Point = [Math.cos(turn) * SHELL.radius, Math.sin(turn) * SHELL.radius, 0];
      return toPixels(inShell(place), camera, size);
    }),
  };
}

function everyCloseUp(size: ViewportSize, angle: AngleId): [PackingId, CloseUp][] {
  return TEXT_WIDTHS.flatMap((widths) => {
    let previous: Placements = new Map();
    return PACKING_IDS.map((packing): [PackingId, CloseUp] => {
      const seen = closeUp(pictureOf(packing, angle, size), size, widths, previous);
      previous = seen.placements;
      return [packing, seen];
    });
  });
}

function gapTo({ left, right, top, bottom }: Rect, [x, y]: Pixels): number {
  return Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom));
}

function isInside(corner: Pixels, outline: readonly Pixels[]): boolean {
  return outline.every(([x, y], index) => {
    const [nextX, nextY] = outline[(index + 1) % outline.length];
    return (nextX - x) * (corner[1] - y) - (nextY - y) * (corner[0] - x) < 0;
  });
}

function crossesRim({ left, right, top, bottom }: Rect, rim: readonly Pixels[]): boolean {
  const corners: Pixels[] = [
    [left, top],
    [right, top],
    [left, bottom],
    [right, bottom],
  ];
  const onRim = rim.some((point) => gapTo({ left, right, top, bottom }, point) === 0);
  return onRim || corners.some((corner) => isInside(corner, rim));
}

function namesOf({ labels }: CloseUp): PartId[] {
  return labels.filter(({ hidden }) => !hidden).map(({ id }) => id);
}

describe('labels of the last close-up', () => {
  beforeAll(() => {
    const resources = {
      materials: new MaterialLibrary(),
      textures: createSceneTextures(),
      software: false,
      stillness: false,
    };
    const { state } = pictureOf('heart', 'front', EVERY_STAGE[0][1].size);
    assembly = runNow(composeFirework(resources, state));
  });

  afterAll(() => assembly.dispose());

  describe.each(EVERY_STAGE)('on %s', (_, { size }) => {
    it.each(ANGLE_IDS)('cover no star of a pattern seen from the %s', (angle) => {
      everyCloseUp(size, angle).forEach(([packing, { labels, stars }]) =>
        labels
          .filter(({ hidden }) => !hidden)
          .forEach(({ id, text }) => {
            const gaps = stars.map(({ at, radius }) => gapTo(text, at) - radius);
            expect(Math.min(...gaps), `${id} beside the ${packing}`).toBeGreaterThan(-TOUCH_PX);
            expect(text.left, id).toBeGreaterThanOrEqual(0);
            expect(text.right, id).toBeLessThanOrEqual(size.width);
          }),
      );
    });

    it.each(ANGLE_IDS)('point at paper that no star hides, seen from the %s', (angle) => {
      everyCloseUp(size, angle).forEach(([packing, { labels, stars }]) =>
        labels
          .filter(({ id }) => id === 'sheet')
          .forEach(({ dot: [x, y] }) => {
            const gaps = stars.map(({ at, radius }) => Math.hypot(at[0] - x, at[1] - y) - radius);
            expect(Math.min(...gaps), packing).toBeGreaterThan(DOT_PX);
          }),
      );
    });

    it('leave the burning fuse in sight', () => {
      everyCloseUp(size, 'front').forEach(([packing, { labels, fuse }]) =>
        labels.forEach(({ id, text }) =>
          expect(
            Math.min(...fuse.map((point) => gapTo(text, point))),
            `${id}, ${packing}`,
          ).not.toBe(0),
        ),
      );
    });

    it.each(ANGLE_IDS)('name what there is room for from the %s, and hide none of it', (angle) => {
      everyCloseUp(size, angle).forEach(([packing, seen]) => {
        const sheet: PartId[] = isFlat(packing) ? ['sheet'] : [];
        const charge: PartId[] = isLinedWithStars(packing) ? [] : ['burstCharge'];
        const all: PartId[] = ['casing', 'stars', ...charge, ...sheet];
        expect(namesOf(seen), packing).toEqual(isSmall(size) ? ['stars', ...sheet] : all);
      });
    });
  });

  it.each(EVERY_STAGE.filter(([, { size }]) => isSmall(size)))(
    'stand outside the rim of the shell on %s',
    (_, { size }) => {
      everyCloseUp(size, 'front').forEach(([packing, { labels, rim }]) =>
        labels.forEach(({ id, text }) =>
          expect(crossesRim(text, rim), `${id} beside the ${packing}`).toBe(false),
        ),
      );
    },
  );
});
