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
import type { CavityLight } from './cavity';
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
const GRAIN_TONES = ['#2c2723', '#7b6750'] as const;
const FRONT = { x: 0, y: 0, z: 1 } as const;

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

class PackedShell implements Shell {
  readonly root = new Group();
  readonly fuse: Fuse;
  readonly kraft: CanvasTexture;
  private readonly light: CavityLight = createCavityLight();
  private readonly stars: InstancedMesh;
  private readonly beside: InstancedBufferAttribute;
  private readonly grains: InstancedMesh;
  private readonly sheet: Mesh;
  private readonly shelf: Mesh;
  private readonly filler: Mesh;
  private readonly lid: Mesh;
  private readonly fadingLid: Mesh;
  private readonly fadingPaper: MeshStandardMaterial;
  private readonly instance = new Object3D();
  private readonly tone = new Color();
  private readonly dye = new Color();
  private packing: PackingId | null = null;
  private shown: readonly Star[] = [];
  private tint = -1;

  constructor(context: PartContext) {
    const { tracker, software } = context;
    this.kraft = tracker.track(kraftTexture());
    const relief = software ? {} : { bumpMap: this.kraft, bumpScale: 1.6 };
    const paper = { map: this.kraft, ...relief, roughness: 0.86, envMapIntensity: 0.8 };
    const edge = tracker.track(layeredEdgeTexture(SHELL.paper / (SHELL.paper + SHELL.wall)));
    const near = tracker.track(sphereSide(SHELL.radius, NEAR_SIDE, OUTSIDE.turns, OUTSIDE.rows));
    this.lid = part(context, 'casing', near, paper);
    this.fadingPaper = registered(
      context,
      'casing',
      new MeshStandardMaterial({ ...paper, transparent: true, depthWrite: false }),
    );
    this.fadingLid = new Mesh(near, this.fadingPaper);
    const lining = this.inside(context, 'casing', { ...FINISH.lining });
    const dark = this.inside(context, 'burstCharge', { ...FINISH.filler });
    const grit = tracker.track(gritTexture());
    const rough = software ? {} : { bumpMap: grit, bumpScale: 1.4 };
    const starMaterial = this.inside(context, 'stars', { ...rough, roughness: 0.96 });
    const grainMaterial = this.inside(context, 'burstCharge', { roughness: 0.92 });
    const capacity = Math.max(...PACKING_IDS.map((id) => starList(id).length));
    const starShape = tracker.track(pellet(STAR_DETAIL));
    this.beside = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    starShape.setAttribute('beside', this.beside);
    this.stars = this.crowd(context, starShape, starMaterial, capacity);
    this.grains = this.crowd(context, tracker.track(pellet(0)), grainMaterial, GRAIN_LIMIT);
    this.sheet = this.solid(
      context,
      new CylinderGeometry(SHEET.radius, SHEET.radius, SHEET.thickness, EDGE_TURNS).rotateX(
        Math.PI / 2,
      ),
      this.inside(context, 'sheet', { ...FINISH.sheet, ...rough }),
    );
    const disc = new CircleGeometry(SHELL_INSIDE - 1, 48);
    const half = (start: number) => new CircleGeometry(SHELL_INSIDE - 1, 32, start, Math.PI);
    const under = SHELF_OUT.clone().multiplyScalar(-FILLER_DEPTH);
    const shelf = half(0)
      .rotateX(RING.tilt - Math.PI / 2)
      .translate(...under.toArray());
    const front = half(Math.PI).translate(0, -FILLER_DEPTH, -FILLER_DEPTH);
    this.shelf = this.solid(context, merged([shelf, front]), dark);
    this.filler = this.solid(context, disc.translate(0, 0, -FILLER_DEPTH), dark);
    this.root.add(
      part(
        context,
        'casing',
        sphereSide(SHELL.radius, FAR_SIDE, OUTSIDE.turns, OUTSIDE.rows),
        paper,
      ),
      this.solid(context, sphereSide(SHELL_INSIDE, FAR_SIDE, LINING.turns, LINING.rows), lining),
      part(context, 'casing', cutEdge(), { map: edge, roughness: 0.92, ...BOTH_SIDES }),
      this.lid,
      this.fadingLid,
      this.stars,
      this.grains,
      this.sheet,
      this.shelf,
      this.filler,
    );
    this.fuse = buildFuse(context, this.root, this.light);
    this.setLid(0);
  }

  setPacking(packing: PackingId): void {
    if (packing === this.packing) return;
    this.packing = packing;
    this.shown = starsInCut(starList(packing), packing);
    const balls = this.shown.map(ballOf);
    this.placeStars(balls);
    this.placeGrains(packing, balls);
    const stepped = packing === 'ring';
    this.sheet.visible = isFlat(packing);
    this.shelf.visible = stepped;
    this.filler.visible = !stepped;
    this.light.uDepth.value = stepped ? CAVITY_DEPTH.stepped : CAVITY_DEPTH.shallow;
    const tint = this.tint;
    this.tint = -1;
    this.setTint(Math.max(tint, 0));
  }

  setTint(share: number): void {
    if (share === this.tint) return;
    this.tint = share;
    this.shown.forEach(({ id, palette }, index) => {
      const varied = 0.82 + ((id * 37) % 11) * 0.034;
      this.tone.set(PLAIN_STAR).multiplyScalar(varied);
      this.dye.set(STAR_COLORS[palette].first).multiplyScalar(0.7 + varied * 0.2);
      this.stars.setColorAt(index, this.tone.lerp(this.dye, share * TINT_STRENGTH));
    });
    if (this.stars.instanceColor) this.stars.instanceColor.needsUpdate = true;
  }

  setLid(share: number): void {
    const fading = share > 0 && share < 1;
    this.lid.visible = share === 1;
    this.fadingLid.visible = fading;
    this.fadingPaper.opacity = share;
  }

  setTurn(turn: number): void {
    this.root.rotation.y = turn;
    this.light.uKey.value.copy(KEY_DIRECTION).applyAxisAngle(new Vector3(0, 1, 0), -turn);
  }

  private inside(
    context: PartContext,
    group: 'casing' | 'stars' | 'burstCharge' | 'sheet',
    finish: ConstructorParameters<typeof MeshStandardMaterial>[0],
  ): MeshStandardMaterial {
    return registered(context, group, shadeCavity(new MeshStandardMaterial(finish), this.light));
  }

  private solid(
    { tracker }: PartContext,
    geometry: BufferGeometry,
    material: MeshStandardMaterial,
  ): Mesh {
    return new Mesh(tracker.track(geometry), material);
  }

  private crowd(
    { tracker }: PartContext,
    geometry: BufferGeometry,
    material: MeshStandardMaterial,
    capacity: number,
  ): InstancedMesh {
    const crowd = tracker.track(new InstancedMesh(geometry, material, capacity));
    crowd.frustumCulled = false;
    return crowd;
  }

  private placeStars(balls: readonly Ball[]): void {
    this.shown.forEach((star, index) => {
      this.instance.position.set(...star.place);
      this.instance.rotation.set(star.id, star.id * 2.1, star.id * 0.7);
      this.instance.scale.setScalar(star.size / 2);
      this.instance.updateMatrix();
      this.stars.setMatrixAt(index, this.instance.matrix);
      const other = shadowNeighbour(balls[index], balls, KEY_DIRECTION);
      const { x, y, z } = other?.centre ?? FRONT;
      this.beside.setXYZW(index, x, y, z, other?.radius ?? 0);
    });
    this.stars.count = this.shown.length;
    this.stars.instanceMatrix.needsUpdate = true;
    this.beside.needsUpdate = true;
  }

  private placeGrains(packing: PackingId, balls: readonly Ball[]): void {
    const grains = packGrains(packing, balls, KEY_DIRECTION).slice(0, GRAIN_LIMIT);
    const [dark, pale] = GRAIN_TONES;
    grains.forEach(({ matrix, tone, light }, index) => {
      this.grains.setMatrixAt(index, matrix);
      this.tone
        .set(dark)
        .lerp(this.dye.set(pale), tone ** 2.4)
        .multiplyScalar(light);
      this.grains.setColorAt(index, this.tone);
    });
    this.grains.count = grains.length;
    this.grains.instanceMatrix.needsUpdate = true;
    if (this.grains.instanceColor) this.grains.instanceColor.needsUpdate = true;
  }
}

export function buildShell(context: PartContext): Shell {
  return new PackedShell(context);
}
