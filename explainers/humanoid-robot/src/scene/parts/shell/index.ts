import { Mesh, Object3D } from 'three';
import type { BufferGeometry, Material } from 'three';
import type { SegmentId } from '../../../ids';
import type { Steps } from '@core/scene/pacing';
import type { PartContext } from '../context';
import type { BuildRobotModule, FigureMount, ModuleInstance, RobotModule } from '../robot/kit';
import type { BodyLabelId, FixedLabelId } from '../types';
import { hingeGeometry, shoeGeometry, soleGeometry, toeGeometry, toeSoleGeometry } from './feet';
import {
  headPoint,
  helmetGeometry,
  neckGeometry,
  neckMetalGeometry,
  stripAnchor,
  stripGeometry,
  visorGeometry,
} from './head';
import { shinWhite, thighBlack, thighWhite, upperArmBlack, upperArmWhite } from './limbs';
import { mirrored } from './loft';
import { shellMaterials, StripLight } from './materials';
import type { ShellMaterials } from './materials';
import { CHEST, chestBlackGeometry, chestWhiteGeometry, pelvisGeometry } from './torso';

type Side = 'right' | 'left';
type Sided = Readonly<Record<Side, BufferGeometry>>;

const SIDES: readonly Side[] = ['right', 'left'];
const OUTWARD_X: Readonly<Record<Side, number>> = { right: -1, left: 1 };
const ANCHOR = {
  head: [0, 0.09, 0.004],
  neck: [0, 0.03, 0.032],
  chest: [0, CHEST.frontY, CHEST.frontZ],
  footSide: 0.05,
  foot: [-0.085, 0.02],
  toe: [0, 0.012, 0.03],
} as const;

interface ShellGeometries {
  readonly helmet: BufferGeometry;
  readonly visor: BufferGeometry;
  readonly strip: BufferGeometry;
  readonly neck: BufferGeometry;
  readonly neckMetal: BufferGeometry;
  readonly chestWhite: BufferGeometry;
  readonly chestBlack: BufferGeometry;
  readonly pelvis: BufferGeometry;
  readonly armWhite: Sided;
  readonly armBlack: Sided;
  readonly thigh: Sided;
  readonly knee: Sided;
  readonly shin: Sided;
  readonly shoe: BufferGeometry;
  readonly sole: BufferGeometry;
  readonly hinge: BufferGeometry;
  readonly toe: BufferGeometry;
  readonly toeSole: BufferGeometry;
}

function sided(build: () => BufferGeometry): Sided {
  const right = build();
  return { right, left: mirrored(right) };
}

function* buildGeometries(context: PartContext): Steps<ShellGeometries> {
  const track = (geometry: BufferGeometry) => context.tracker.track(geometry);
  const head = {
    helmet: track(helmetGeometry()),
    visor: track(visorGeometry()),
    strip: track(stripGeometry()),
    neck: track(neckGeometry()),
    neckMetal: track(neckMetalGeometry()),
  };
  yield;
  const torso = {
    chestWhite: track(chestWhiteGeometry()),
    chestBlack: track(chestBlackGeometry()),
    pelvis: track(pelvisGeometry()),
  };
  yield;
  const trackSided = (build: () => BufferGeometry): Sided => {
    const pair = sided(build);
    return { right: track(pair.right), left: track(pair.left) };
  };
  const arms = { armWhite: trackSided(upperArmWhite), armBlack: trackSided(upperArmBlack) };
  yield;
  const legs = {
    thigh: trackSided(thighWhite),
    knee: trackSided(thighBlack),
    shin: trackSided(shinWhite),
  };
  yield;
  const feet = {
    shoe: track(shoeGeometry()),
    sole: track(soleGeometry()),
    hinge: track(hingeGeometry()),
    toe: track(toeGeometry()),
    toeSole: track(toeSoleGeometry()),
  };
  return { ...head, ...torso, ...arms, ...legs, ...feet };
}

function anchorAt(parent: Object3D, [x, y, z]: readonly number[]): Object3D {
  const anchor = new Object3D();
  anchor.position.set(x, y, z);
  parent.add(anchor);
  return anchor;
}

class ShellMount {
  readonly labels = new Map<BodyLabelId, Object3D>();
  readonly fixedLabels = new Map<FixedLabelId, Object3D>();

  private readonly figure: FigureMount;
  private readonly geometries: ShellGeometries;
  private readonly materials: ShellMaterials;

  constructor(
    figure: FigureMount,
    geometries: ShellGeometries,
    materials: ShellMaterials,
    strip: StripLight,
  ) {
    this.figure = figure;
    this.geometries = geometries;
    this.materials = materials;
    const g = geometries;
    const m = materials;
    const helmet = this.add('head', g.helmet, m.helmet);
    this.add('head', g.visor, m.visor);
    const stripMesh = this.add('head', g.strip, strip.material);
    const neck = this.add('neck', g.neck, m.neck);
    this.add('neck', g.neckMetal, m.neckMetal);
    this.labels.set('head', anchorAt(helmet, headPoint(0, ANCHOR.head[1], ANCHOR.head[2])));
    this.labels.set('neck', anchorAt(neck, ANCHOR.neck));
    if (figure.role === 'unfinished')
      this.fixedLabels.set('lightStrip', anchorAt(stripMesh, stripAnchor()));
    this.addFeet();
    if (figure.role === 'walker') this.addCovers();
    else this.labels.set('chest', anchorAt(figure.segment('chest'), ANCHOR.chest));
  }

  private add(segment: SegmentId, geometry: BufferGeometry, material: Material): Mesh {
    const mesh = new Mesh(geometry, material);
    this.figure.segment(segment).add(mesh);
    return mesh;
  }

  private addFeet(): void {
    const g = this.geometries;
    const m = this.materials;
    for (const side of SIDES) {
      const shoe = this.add(`${side}Foot`, g.shoe, m.shoe);
      this.add(`${side}Foot`, g.sole, m.sole);
      this.add(`${side}Foot`, g.hinge, m.hinge);
      const toe = this.add(`${side}Toe`, g.toe, m.toeShoe);
      this.add(`${side}Toe`, g.toeSole, m.toeSole);
      if (side !== 'right') continue;
      const [y, z] = ANCHOR.foot;
      this.labels.set('foot', anchorAt(shoe, [OUTWARD_X[side] * ANCHOR.footSide, y, z]));
      this.labels.set('toe', anchorAt(toe, ANCHOR.toe));
    }
  }

  private addCovers(): void {
    const g = this.geometries;
    const m = this.materials;
    const chest = this.add('chest', g.chestWhite, m.chestWhite);
    this.add('chest', g.chestBlack, m.chestBlack);
    this.add('pelvis', g.pelvis, m.black);
    this.labels.set('chest', anchorAt(chest, ANCHOR.chest));
    for (const side of SIDES) {
      this.add(`${side}UpperArm`, g.armWhite[side], m.white);
      this.add(`${side}UpperArm`, g.armBlack[side], m.black);
      this.add(`${side}Thigh`, g.thigh[side], m.white);
      this.add(`${side}Thigh`, g.knee[side], m.black);
      this.add(`${side}Shin`, g.shin[side], m.white);
    }
  }
}

export const buildShell: BuildRobotModule = function* (context: PartContext): Steps<RobotModule> {
  const materials = shellMaterials(context);
  const strips = { walker: new StripLight(context), unfinished: new StripLight(context) };
  yield;
  const geometries = yield* buildGeometries(context);
  return {
    mount(figure: FigureMount): ModuleInstance {
      const strip = strips[figure.role];
      const mount = new ShellMount(figure, geometries, materials, strip);
      const walker = figure.role === 'walker';
      return {
        labels: mount.labels,
        fixedLabels: mount.fixedLabels,
        setState(state, robot) {
          if (walker) materials.fade.set(robot.shell);
          else strip.level.value = state.reading.unfinished.light;
        },
      };
    },
  };
};
