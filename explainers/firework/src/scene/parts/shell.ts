import {
  CircleGeometry,
  Color,
  CylinderGeometry,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Vector2,
  Vector3,
} from 'three';
import type { BufferGeometry, CanvasTexture } from 'three';
import { seededRandom } from '@core/random';
import type { MaterialFinish } from '@core/scene/materials';
import { registered } from '@core/scene/meshes';
import type { PackingId, Star } from '../../ids';
import { PACKING_IDS } from '../../ids';
import { RING, SHEET, SHELL, SHELL_INSIDE } from '../../model/geometry';
import { isFlat, starList } from '../../model/packing';
import { STAR_COLORS } from '../../theme';
import { FINISH } from '../finishes';
import { paintedTexture } from '../geometry/canvas';
import { merged } from '../geometry/merge';
import { SHELF_OUT, packGrains, shadowNeighbour, starsInCut } from '../geometry/packed';
import type { Ball } from '../geometry/packed';
import { kraftTexture, layeredEdgeTexture, sphereSide } from '../geometry/paper';
import { pellet } from '../geometry/pellets';
import { KEY_DIRECTION } from '../lighting';
import { createCavityLight, shadeCavity } from './cavity';
import { BOTH_SIDES, part } from './context';
import type { PartContext } from './context';
import { buildFuse } from './fuse';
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
const OUTSIDE = { turns: 64, rows: 36 } as const;
const LINING = { turns: 40, rows: 24 } as const;
const EDGE_TURNS = 96;
const STAR_DETAIL = 2;
const GRAIN_LIMIT = 1400;
const FILLER_DEPTH = 9;
const CAVITY_DEPTH = { shallow: 26, stepped: 95 } as const;
const PLAIN_STAR = '#5b554e';
const TINT_STRENGTH = 0.78;
const GRAIN_TONES = { dark: '#2c2723', pale: '#7b6750' } as const;
const FRONT = { x: 0, y: 0, z: 1 } as const;
const UP = new Vector3(0, 1, 0);

function gritTexture(): CanvasTexture {
  const random = seededRandom(5);
  return paintedTexture(128, 128, (context) => {
    context.fillStyle = '#808080';
    context.fillRect(0, 0, 128, 128);
    for (let count = 0; count < 2600; count += 1) {
      const tone = 70 + random() * 130;
      context.fillStyle = `rgb(${tone},${tone},${tone})`;
      context.fillRect(random() * 128, random() * 128, 1.8, 1.8);
    }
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
  const crowd = (geometry: BufferGeometry, material: MeshStandardMaterial, capacity: number) => {
    const made = tracker.track(new InstancedMesh(tracker.track(geometry), material, capacity));
    made.frustumCulled = false;
    return made;
  };

  const kraft = tracker.track(kraftTexture());
  const relief = software ? {} : { bumpMap: kraft, bumpScale: 1.6 };
  const paper = { map: kraft, ...relief, roughness: 0.86, envMapIntensity: 0.8 };
  const edge = tracker.track(layeredEdgeTexture(SHELL.paper / (SHELL.paper + SHELL.wall)));
  const near = tracker.track(sphereSide(SHELL.radius, NEAR_SIDE, OUTSIDE.turns, OUTSIDE.rows));
  const far = sphereSide(SHELL.radius, FAR_SIDE, OUTSIDE.turns, OUTSIDE.rows);
  const lid = part(context, 'casing', near, paper);
  const fading = registered(
    context,
    'casing',
    new MeshStandardMaterial({ ...paper, transparent: true, depthWrite: false }),
  );
  const fadingLid = new Mesh(near, fading);
  const grit = tracker.track(gritTexture());
  const rough = software ? {} : { bumpMap: grit, bumpScale: 1.4 };
  const starShape = pellet(STAR_DETAIL);
  const capacity = Math.max(...PACKING_IDS.map((id) => starList(id).length));
  const beside = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  starShape.setAttribute('beside', beside);
  const stars = crowd(starShape, inside('stars', { ...rough, roughness: 0.96 }), capacity);
  const grains = crowd(pellet(0), inside('burstCharge', { roughness: 0.92 }), GRAIN_LIMIT);
  const sheetShape = new CylinderGeometry(SHEET.radius, SHEET.radius, SHEET.thickness, EDGE_TURNS);
  const sheet = solid(
    sheetShape.rotateX(Math.PI / 2),
    inside('sheet', { ...FINISH.sheet, ...rough }),
  );
  const dark = inside('burstCharge', FINISH.filler);
  const half = (start: number) => new CircleGeometry(SHELL_INSIDE - 1, 32, start, Math.PI);
  const under = SHELF_OUT.clone().multiplyScalar(-FILLER_DEPTH);
  const sloped = half(0)
    .rotateX(RING.tilt - Math.PI / 2)
    .translate(...under.toArray());
  const front = half(Math.PI).translate(0, 0, -FILLER_DEPTH);
  const upper = half(0).translate(0, 0, -FILLER_DEPTH);
  const shelf = solid(merged([sloped, front.clone().translate(0, -FILLER_DEPTH, 0)]), dark);
  const filler = solid(merged([front, upper]), dark);
  root.add(
    part(context, 'casing', far, paper),
    solid(
      sphereSide(SHELL_INSIDE, FAR_SIDE, LINING.turns, LINING.rows),
      inside('casing', FINISH.lining),
    ),
    part(context, 'casing', cutEdge(), { map: edge, roughness: 0.92, ...BOTH_SIDES }),
    ...[lid, fadingLid, stars, grains, sheet, shelf, filler],
  );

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
      const other = shadowNeighbour(balls[index], balls, KEY_DIRECTION);
      const { x, y, z } = other?.centre ?? FRONT;
      beside.setXYZW(index, x, y, z, other?.radius ?? 0);
    });
    stars.count = drawn.length;
    stars.instanceMatrix.needsUpdate = true;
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
      drawn = starsInCut(starList(packing), packing);
      const balls = drawn.map(ballOf);
      placeStars(balls);
      placeGrains(packing, balls);
      paint();
      const stepped = packing === 'ring';
      sheet.visible = isFlat(packing);
      shelf.visible = stepped;
      filler.visible = !stepped;
      light.uDepth.value = stepped ? CAVITY_DEPTH.stepped : CAVITY_DEPTH.shallow;
    },
    setTint(share) {
      if (share === tinted) return;
      tinted = share;
      paint();
    },
    setLid(share) {
      lid.visible = share === 1;
      fadingLid.visible = share > 0 && share < 1;
      fading.opacity = share;
    },
    setTurn(turn) {
      root.rotation.y = turn;
      light.uKey.value.copy(KEY_DIRECTION).applyAxisAngle(UP, -turn);
    },
  };
}
