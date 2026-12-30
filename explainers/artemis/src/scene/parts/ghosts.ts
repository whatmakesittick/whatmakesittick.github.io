import { Mesh } from 'three';
import type { BufferGeometry, Group } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { anchorAt, namedGroup } from '@core/scene/parts';
import type { AssemblyState, PartId, PieceId, Point } from '../../ids';
import { BOOSTER, CONE, CORE, ENGINE_PLACES, MODULE, SEA_Y, UPPER } from '../../model/scale';
import { ROUTE } from '../../theme';
import { LAYERS } from '../constants';
import { around, joined, lathe, rod } from '../geometry/solids';
import type { Profile } from '../geometry/solids';
import { applyPose } from '../pose';
import { GHOST_FRAGMENT, GHOST_VERTEX } from '../shaders/ghost';
import { COVERING, level, shaded, unpicked } from './context';
import type { PartContext, SceneUnit } from './context';
import { Easing } from './easing';

const APPEARS_S = 0.4;
const STANDS_AT: Point = [0, SEA_Y, -25];
const BELL: Profile = [
  [0, 1.2],
  [1.3, 0.94],
  [2.5, 0.5],
  [3.2, 0.25],
  [4.2, 0.5],
];
const CORE_SHAPE: Profile = [
  [4.2, 3.95],
  [CORE.engineSection[0], CORE.radius],
  [CORE.forwardSkirt[1], CORE.radius],
  [CONE.span[1], CONE.topRadius],
];
const BOOSTER_SHAPE: Profile = [
  [BOOSTER.span[0], 1.6],
  [1, 1.2],
  [1.05, 2.5],
  [3.4, BOOSTER.radius],
  [47.6, BOOSTER.radius],
  [50.4, 1.17],
  [52.5, 0.52],
  [BOOSTER.span[1], 0.02],
];
const UPPER_SHAPE: Profile = [
  [CONE.span[1], UPPER.radius],
  [UPPER.ring[0], UPPER.ringRadius],
  [UPPER.span[1], UPPER.ringRadius],
];
const MODULE_SHAPE: Profile = [
  [MODULE.engine[0], 0.56],
  [MODULE.body[0], 0.3],
  [MODULE.body[0] + 0.02, MODULE.bottomRadius],
  [81.7, MODULE.bottomRadius],
  [81.95, MODULE.topRadius],
  [MODULE.body[1], MODULE.topRadius],
];
const TOWER_SHAPE: Profile = [
  [83.1, 2.62],
  [85, 2.36],
  [87, 1.62],
  [88.4, 0.84],
  [89.2, 0.52],
  [93.9, 0.46],
  [96.9, 0.44],
  [98.3, 0.02],
];

const SEGMENTS = { segments: 56, crease: 0.9 } as const;

function hoops(radius: number, places: readonly number[]): readonly BufferGeometry[] {
  return places.map((at) =>
    lathe(
      [
        [at - 0.06, radius + 0.02],
        [at + 0.06, radius + 0.02],
      ],
      SEGMENTS,
    ),
  );
}

interface GhostPlan {
  readonly part: PartId;
  readonly piece: PieceId;
  readonly label: Point;
  readonly shape: () => readonly BufferGeometry[];
}

const PLANS: readonly GhostPlan[] = [
  {
    part: 'goneBoosters',
    piece: 'boosterEast',
    label: [-BOOSTER.offset - 1, 30, 1],
    shape: () =>
      [-1, 1].flatMap((side) =>
        [lathe(BOOSTER_SHAPE, SEGMENTS), ...hoops(BOOSTER.radius, [...BOOSTER.segments, 47.6])].map(
          (part) => part.translate(side * BOOSTER.offset, 0, 0),
        ),
      ),
  },
  {
    part: 'goneTower',
    piece: 'tower',
    label: [0.4, 95, 0.2],
    shape: () => [
      lathe(TOWER_SHAPE, SEGMENTS),
      ...[0, 1, 2, 3].map((jet) => {
        const turn = (jet * Math.PI) / 2 + Math.PI / 4;
        return rod(around(0.4, turn, 93), around(0.95, turn, 92.1), 0.17, 12, 0.3);
      }),
    ],
  },
  {
    part: 'goneCore',
    piece: 'core',
    label: [1.5, 34, 3.9],
    shape: () => [
      lathe(CORE_SHAPE, SEGMENTS),
      ...hoops(CORE.radius, [CORE.hydrogen[0], ...CORE.ring, ...CORE.forwardSkirt]),
      ...Object.values(ENGINE_PLACES).map(([x, z]) =>
        lathe(BELL, { segments: 24, crease: 0.9 }).translate(x, 0, z),
      ),
    ],
  },
  {
    part: 'goneUpper',
    piece: 'upper',
    label: [1.2, 75, 2.2],
    shape: () => [lathe(UPPER_SHAPE, SEGMENTS)],
  },
  {
    part: 'goneModule',
    piece: 'module',
    label: [-1.2, 80.6, 2],
    shape: () => [lathe(MODULE_SHAPE, SEGMENTS)],
  },
];

export interface Ghosts extends SceneUnit {
  readonly group: Group;
}

export function buildGhosts(context: PartContext): Ghosts {
  const group = namedGroup('ghosts');
  const uBehind = level(1);
  const uShown = level(1);
  const shown = new Easing(APPEARS_S, context.stillness);
  const material = shaded(
    context,
    UNDIMMED_GROUP,
    { uBehind, uShown },
    {
      vertexShader: GHOST_VERTEX,
      fragmentShader: GHOST_FRAGMENT(ROUTE.ghost),
      ...COVERING,
    },
  );
  const parts = PLANS.map(({ part, piece, label, shape }) => {
    const mesh = unpicked(new Mesh(context.tracker.track(joined(shape())), material));
    mesh.name = part;
    mesh.renderOrder = LAYERS.ghosts;
    context.anchors.set(part, anchorAt(mesh, ...label));
    group.add(mesh);
    return { mesh, piece };
  });
  let wanted = false;
  const appear = () => {
    uShown.value = shown.value;
    group.visible = wanted && uShown.value > 0;
  };
  return {
    group,
    update(deltaSeconds) {
      if (!shown.advance(deltaSeconds)) return false;
      appear();
      return true;
    },
    setState({ show, map, pose, pieces, view }: AssemblyState) {
      wanted = show.gone && map === null;
      shown.aim(view === 'chutes' ? 0 : 1);
      appear();
      if (!group.visible) return;
      const standing = view === 'standing';
      uBehind.value = standing ? 0 : 1;
      if (standing) {
        group.position.set(...STANDS_AT);
        group.quaternion.identity();
      } else applyPose(group, pose);
      parts.forEach(({ mesh, piece }) => {
        mesh.visible = pieces[piece].state !== 'on';
      });
    },
  };
}
