import {
  CircleGeometry,
  Color,
  CylinderGeometry,
  Group,
  InstancedBufferAttribute,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { BufferGeometry, CanvasTexture } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import { registered } from '@core/scene/meshes';
import type { PackingId, Star } from '../../ids';
import { PACKING_IDS } from '../../ids';
import { PATTERN, SHEET, SHELL, SHELL_INSIDE } from '../../model/geometry';
import { isFlat, starList } from '../../model/packing';
import { STAR_COLORS } from '../../theme';
import { FINISH } from '../finishes';
import { paintedTexture, speckle } from '../geometry/canvas';
import { packGrains, shadowNeighbour, starsInCut } from '../geometry/packed';
import type { Ball } from '../geometry/packed';
import { kraftTexture, layeredEdgeTexture, sphereSide } from '../geometry/paper';
import { pellet } from '../geometry/pellets';
import { KEY_DIRECTION } from '../lighting';
import { createCavityLight, shadeCavity } from './cavity';
import { BOTH_SIDES, part } from './context';
import { crowd } from './crowd';
import type { PartContext } from './context';
import { buildFuse } from './fuse';
import { GLASSY } from './material';
import type { Fuse } from './fuse';

export interface Shell {
  readonly root: Group;
  readonly fuse: Fuse;
  readonly kraft: CanvasTexture;
  setPacking(packing: PackingId): void;
  setTint(share: number): void;
  setLid(share: number): void;
  setTurn(turn: number): void;
}

const FAR_SIDE = Math.PI;
const NEAR_SIDE = 0;
const OUTSIDE = { turns: 48, rows: 30 } as const;
const LINING = { turns: 40, rows: 24 } as const;
const EDGE_TURNS = 96;
const STAR_DETAIL = 2;
const GRAIN_LIMIT = 1700;
const FILLER_DEPTH = 7.4;
const SHEET_SHADOW = { width: 17, slip: 5.4 } as const;
const PLAIN_STAR = '#5b554e';
const TINT_STRENGTH = 0.78;
const GRAIN_TONES = { dark: '#2c2723', pale: '#7b6750' } as const;
const FACE_OUT = new Vector3(0, 0, 1);
const UP = new Vector3(0, 1, 0);

function gritTexture(): CanvasTexture {
  return paintedTexture(128, 128, (context) => {
    context.fillStyle = '#808080';
    context.fillRect(0, 0, 128, 128);
    speckle(context, 2600, [128, 128], [70, 200]);
  });
}

function cutEdge(): LatheGeometry {
  const rim = new LatheGeometry(
    [new Vector2(SHELL_INSIDE, 0), new Vector2(SHELL.radius, 0)],
    EDGE_TURNS,
  );
  return rim.rotateX(Math.PI / 2);
}

function ballOf({ place, size }: Star): Ball {
  return { centre: new Vector3(...place), radius: size / 2 };
}

export function buildShell(context: PartContext): Shell {
  const { tracker, software } = context;
  const root = new Group();
  const light = createCavityLight();
  const instance = new Object3D();
  const tone = new Color();
  const dye = new Color();
  let packed: PackingId | null = null;
  let drawn: readonly Star[] = [];
  let tinted = 0;

  const inside = (group: 'casing' | 'stars' | 'burstCharge' | 'sheet', finish: MaterialFinish) =>
    registered(context, group, shadeCavity(new MeshStandardMaterial(finish), light));
  const solid = (geometry: BufferGeometry, material: MeshStandardMaterial) =>
    new Mesh(tracker.track(geometry), material);
  const kraft = tracker.track(kraftTexture());
  const relief = software ? {} : { bumpMap: kraft, bumpScale: 1.6 };
  const paper = { map: kraft, ...relief, roughness: 0.86, envMapIntensity: 0.8 };
  const edge = tracker.track(layeredEdgeTexture(SHELL.paper / (SHELL.paper + SHELL.wall)));
  const far = sphereSide(SHELL.radius, FAR_SIDE, OUTSIDE.turns, OUTSIDE.rows);
  const lid = part(
    context,
    'casing',
    sphereSide(SHELL.radius, NEAR_SIDE, OUTSIDE.turns, OUTSIDE.rows),
    paper,
  );
  const closed = lid.material;
  const fading = registered(context, 'casing', new MeshStandardMaterial({ ...paper, ...GLASSY }));
  const grit = tracker.track(gritTexture());
  const rough = software ? {} : { bumpMap: grit, bumpScale: 1.4 };
  const starShape = pellet(STAR_DETAIL);
  const capacity = Math.max(...PACKING_IDS.map((id) => starList(id).length));
  const beside = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  starShape.setAttribute('beside', beside);
  const stars = crowd(context, starShape, inside('stars', { ...rough, roughness: 0.96 }), capacity);
  const grains = crowd(context, pellet(0), inside('burstCharge', { roughness: 0.92 }), GRAIN_LIMIT);
  const sheetShape = new CylinderGeometry(SHEET.radius, SHEET.radius, SHEET.thickness, EDGE_TURNS);
  const sheet = solid(
    sheetShape.rotateX(Math.PI / 2),
    inside('sheet', { ...FINISH.sheet, ...rough }),
  );
  const shadows = crowd(
    context,
    new PlaneGeometry(SHEET_SHADOW.width, SHEET_SHADOW.width),
    registered(
      context,
      'sheet',
      new MeshBasicMaterial({ map: context.textures.shadow, opacity: 0.75, ...GLASSY }),
    ),
    Math.max(...PACKING_IDS.filter(isFlat).map((id) => starList(id).length)),
  );
  shadows.position
    .copy(KEY_DIRECTION)
    .multiplyScalar(-SHEET_SHADOW.slip / KEY_DIRECTION.z)
    .setZ(SHEET.thickness - PATTERN.plane);
  const dark = inside('burstCharge', FINISH.filler);
  const floor = solid(new CircleGeometry(SHELL_INSIDE - 1, EDGE_TURNS), dark);
  floor.position.z = -FILLER_DEPTH;
  const lining = sphereSide(SHELL_INSIDE, FAR_SIDE, LINING.turns, LINING.rows);
  const filling = new Group();
  filling.add(
    solid(lining, inside('casing', FINISH.lining)),
    part(context, 'casing', cutEdge(), { map: edge, roughness: 0.92, ...BOTH_SIDES }),
    ...[stars, grains, sheet, shadows, floor],
  );
  root.add(part(context, 'casing', far, paper), lid, filling);

  const paint = () => {
    drawn.forEach(({ id, palette }, index) => {
      const varied = 0.82 + ((id * 37) % 11) * 0.034;
      tone.set(PLAIN_STAR).multiplyScalar(varied);
      dye.set(STAR_COLORS[palette].first).multiplyScalar(0.7 + varied * 0.2);
      stars.setColorAt(index, tone.lerp(dye, tinted * TINT_STRENGTH));
    });
    if (stars.instanceColor) stars.instanceColor.needsUpdate = true;
  };

  const placeStars = (balls: readonly Ball[]) => {
    drawn.forEach((star, index) => {
      instance.position.set(...star.place);
      instance.rotation.set(star.id, star.id * 2.1, star.id * 0.7);
      instance.scale.setScalar(star.size / 2);
      instance.updateMatrix();
      stars.setMatrixAt(index, instance.matrix);
      if (sheet.visible) {
        instance.matrix.makeTranslation(instance.position);
        shadows.setMatrixAt(index, instance.matrix);
      }
      const other = shadowNeighbour(balls[index], balls, KEY_DIRECTION);
      const { x, y, z } = other?.centre ?? FACE_OUT;
      beside.setXYZW(index, x, y, z, other?.radius ?? 0);
    });
    stars.count = drawn.length;
    stars.instanceMatrix.needsUpdate = true;
    if (sheet.visible) shadows.count = drawn.length;
    shadows.instanceMatrix.needsUpdate = true;
    beside.needsUpdate = true;
  };

  const placeGrains = (packing: PackingId, balls: readonly Ball[]) => {
    const placed = packGrains(packing, balls, KEY_DIRECTION).slice(0, GRAIN_LIMIT);
    placed.forEach(({ matrix, tone: shade, light: lit }, index) => {
      grains.setMatrixAt(index, matrix);
      tone.set(GRAIN_TONES.dark).lerp(dye.set(GRAIN_TONES.pale), shade ** 2.4);
      grains.setColorAt(index, tone.multiplyScalar(lit));
    });
    grains.count = placed.length;
    grains.instanceMatrix.needsUpdate = true;
    if (grains.instanceColor) grains.instanceColor.needsUpdate = true;
  };

  return {
    root,
    kraft,
    fuse: buildFuse(context, root, light),
    setPacking(packing) {
      if (packing === packed) return;
      packed = packing;
      sheet.visible = isFlat(packing);
      shadows.visible = sheet.visible;
      drawn = starsInCut(starList(packing));
      const balls = drawn.map(ballOf);
      placeStars(balls);
      placeGrains(packing, balls);
      paint();
    },
    setTint(share) {
      if (share === tinted) return;
      tinted = share;
      paint();
    },
    setLid(share) {
      lid.visible = share > 0;
      lid.material = share < 1 ? fading : closed;
      fading.opacity = share;
      filling.visible = share < 1;
    },
    setTurn(turn) {
      root.rotation.y = turn;
      light.uKey.value.copy(KEY_DIRECTION).applyAxisAngle(UP, -turn);
    },
  };
}
