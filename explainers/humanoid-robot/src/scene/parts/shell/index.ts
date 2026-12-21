import { Mesh } from 'three';
import type { Object3D } from 'three';
import { anchorAt } from '@core/scene/parts';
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
import { shellMaterials, stripLight } from './materials';
import type { ShellMaterials, StripLight } from './materials';
import { CHEST, chestBlackGeometry, chestWhiteGeometry, pelvisGeometry } from './torso';

type Geometries =
  ReturnType<typeof buildGeometries> extends Generator<unknown, infer R> ? R : never;

const SIDES = ['right', 'left'] as const;

function* buildGeometries(context: PartContext) {
  const track = (geometry: BufferGeometry) => context.tracker.track(geometry);
  const head = {
    helmet: track(helmetGeometry()),
    visor: track(visorGeometry()),
    strip: track(stripGeometry()),
    neck: track(neckGeometry()),
    neckMetal: track(neckMetalGeometry()),
  };
  yield;
  const chestWhite = track(chestWhiteGeometry());
  yield;
  const chestBlack = track(chestBlackGeometry());
  yield;
  const torso = { chestWhite, chestBlack, pelvis: track(pelvisGeometry()) };
  yield;
  const arms = { armWhite: track(upperArmWhite()), armBlack: track(upperArmBlack()) };
  yield;
  const legs = { thigh: track(thighWhite()), knee: track(thighBlack()), shin: track(shinWhite()) };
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

function mountShell(
  figure: FigureMount,
  g: Geometries,
  m: ShellMaterials,
  strip: StripLight,
): ModuleInstance {
  const labels = new Map<BodyLabelId, Object3D>();
  const fixedLabels = new Map<FixedLabelId, Object3D>();
  const add = (segment: SegmentId, geometry: BufferGeometry, material: Material) => {
    const mesh = new Mesh(geometry, material);
    figure.segment(segment).add(mesh);
    return mesh;
  };
  const helmet = add('head', g.helmet, m.helmet);
  add('head', g.visor, m.visor);
  const stripMesh = add('head', g.strip, strip.material);
  const neck = add('neck', g.neck, m.neck);
  add('neck', g.neckMetal, m.neckMetal);
  labels.set('head', anchorAt(helmet, ...headPoint(0, 0.09, 0.004)));
  labels.set('neck', anchorAt(neck, 0, 0.03, 0.032));
  if (figure.role === 'unfinished') {
    fixedLabels.set('lightStrip', anchorAt(stripMesh, ...stripAnchor()));
  }
  SIDES.forEach((side) => {
    const shoe = add(`${side}Foot`, g.shoe, m.shoe);
    add(`${side}Foot`, g.sole, m.sole);
    add(`${side}Foot`, g.hinge, m.hinge);
    const toe = add(`${side}Toe`, g.toe, m.toeShoe);
    add(`${side}Toe`, g.toeSole, m.toeSole);
    if (side !== 'right') return;
    labels.set('foot', anchorAt(shoe, -0.05, -0.085, 0.02));
    labels.set('toe', anchorAt(toe, 0, 0.012, 0.03));
  });
  if (figure.role !== 'walker') {
    labels.set('chest', anchorAt(figure.segment('chest'), 0, CHEST.frontY, CHEST.frontZ));
    return {
      labels,
      fixedLabels,
      setState(state) {
        strip.level.value = state.reading.unfinished.light;
      },
    };
  }
  const chest = add('chest', g.chestWhite, m.chestWhite);
  add('chest', g.chestBlack, m.chestBlack);
  add('pelvis', g.pelvis, m.black);
  labels.set('chest', anchorAt(chest, 0, CHEST.frontY, CHEST.frontZ));
  SIDES.forEach((side) => {
    const cover = (segment: SegmentId, geometry: BufferGeometry, material: Material) => {
      add(segment, geometry, material).scale.x = side === 'left' ? -1 : 1;
    };
    cover(`${side}UpperArm`, g.armWhite, m.white);
    cover(`${side}UpperArm`, g.armBlack, m.black);
    cover(`${side}Thigh`, g.thigh, m.white);
    cover(`${side}Thigh`, g.knee, m.black);
    cover(`${side}Shin`, g.shin, m.white);
  });
  return {
    labels,
    fixedLabels,
    setState(_, robot) {
      m.fade.set(robot.shell);
    },
  };
}

export const buildShell: BuildRobotModule = function* (context: PartContext): Steps<RobotModule> {
  const materials = shellMaterials(context);
  const strips = { walker: stripLight(context), unfinished: stripLight(context) };
  yield;
  const geometries = yield* buildGeometries(context);
  return {
    mount: (figure) => mountShell(figure, geometries, materials, strips[figure.role]),
  };
};
