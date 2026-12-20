import { Mesh, Object3D, Vector2 } from 'three';
import type { BufferGeometry, MeshStandardMaterial } from 'three';
import { STRUCTURE_GROUP } from '@core/scene/materials';
import type { Point } from '../../../ids';
import { SIDE_IDS } from '../../../ids';
import { schemeColors } from '../../../theme';
import { FINISH } from '../../finishes';
import { materialOf } from '../context';
import type { MaterialGroup, PartContext } from '../context';
import type { BodyLabelId } from '../types';
import type {
  BuildRobotModule,
  FigureMount,
  ModuleInstance,
  RobotModule,
  RobotRole,
} from '../robot/kit';
import { LINEAR, housingGeometry, rodGeometry } from './actuatorShapes';
import { createSectionCut, withSection } from './cut';
import type { SectionCut } from './cut';
import { KNEE_SECTION_GROUPS, sectionMaterials } from './materials';
import {
  BATTERY_FRONT,
  COMPUTER_FRONT,
  batteryGeometry,
  computerGeometry,
  drumBatches,
} from './drums';
import type { DrumBatch } from './drums';
import { footLugGeometry, frameGeometries } from './frame';
import { HaloField, createHaloShared, scaleHalo } from './halo';
import type { HaloShared } from './halo';
import { haloEntries } from './haloEntries';
import { mountKnee } from './knee';
import type { KneeInstance, KneeMaterials, SectionMaterials } from './knee';
import { sharedKneeShapes } from './kneeShapes';
import type { KneeShapes } from './kneeShapes';
import { LINEAR_SETS, mountLinear } from './linear';
import type { LinearShapes } from './linear';
import { Palette } from './paint';

const ROD_LENGTHS = { elbowActuator: 0.15, hipActuator: 0.2, ankleActuators: 0.24 } as const;
const SECTION_SHELL_BELOW = 0.5;
const FRAME_FINISH = { roughness: 0.36, envMapIntensity: 0.7 } as const;
const CUT_SEGMENT = 'rightThigh';
const FRAME_WINDOW = [-0.36, 0.03] as const;
const SHOULDER_ANCHOR: Point = [-0.183, 0.391, 0.045];
const HIP_ANCHOR: Point = [-0.09, 0, -0.07];
const BAY_MOTOR: Point = [0, -0.16, -0.055];
const BAY_SCREW: Point = [0, -0.14, -0.058];
const BAY_ROD: Point = [0, -0.3, -0.04];

interface Shared {
  readonly context: PartContext;
  readonly frames: Map<string, BufferGeometry>;
  readonly frame: MeshStandardMaterial;
  readonly cutFrame: MeshStandardMaterial;
  readonly drums: readonly DrumBatch[];
  readonly linear: ReadonlyMap<MaterialGroup, LinearShapes>;
  readonly knee: KneeShapes;
  readonly kneeMaterials: KneeMaterials;
  readonly section: SectionMaterials;
  readonly footLug: BufferGeometry;
  readonly battery: BufferGeometry;
  readonly computer: BufferGeometry;
  readonly palettes: Readonly<Record<RobotRole, Palette>>;
  readonly halo: HaloShared;
}

function track(context: PartContext, geometry: BufferGeometry): BufferGeometry {
  return context.tracker.track(geometry);
}

function linearShapes(context: PartContext): Map<MaterialGroup, LinearShapes> {
  return new Map(
    LINEAR_SETS.map((set) => {
      const size = LINEAR[set.design];
      const group = set.group as keyof typeof ROD_LENGTHS;
      return [
        set.group,
        {
          housing: track(context, housingGeometry(size)),
          rod: track(context, rodGeometry(size, ROD_LENGTHS[group])),
          rodMaterial: materialOf(context, set.group, FINISH.brightRod),
          housingLength: size.length,
        },
      ];
    }),
  );
}

function anchorAt(parent: Object3D, at: Point): Object3D {
  const anchor = new Object3D();
  anchor.position.set(...at);
  parent.add(anchor);
  return anchor;
}

function mountFigure(shared: Shared, figure: FigureMount): ModuleInstance {
  const { context, palettes } = shared;
  const palette = palettes[figure.role];
  const walker = figure.role === 'walker';
  const labels = new Map<BodyLabelId, Object3D>();
  shared.frames.forEach((geometry, id) => {
    figure
      .segment(id as Parameters<FigureMount['segment']>[0])
      .add(new Mesh(geometry, walker && id === CUT_SEGMENT ? shared.cutFrame : shared.frame));
  });
  shared.drums.forEach((batch) => {
    const drum = palette.use(new Mesh(batch.geometry), palette.paint(batch.group, batch.design));
    figure.segment(batch.segment).add(drum);
    if (batch.segment === 'chest' && batch.group === 'shoulderActuator') {
      labels.set('shoulderActuator', anchorAt(drum, SHOULDER_ANCHOR));
    }
    if (batch.group === 'hipActuator' && batch.design === 'rotary180') {
      labels.set('hipActuator', anchorAt(drum, HIP_ANCHOR));
    }
  });
  const chest = figure.segment('chest');
  const battery = new Mesh(shared.battery, materialOf(context, 'battery', FINISH.batteryHousing));
  const computer = new Mesh(
    shared.computer,
    materialOf(context, 'computer', FINISH.computerHousing),
  );
  chest.add(battery, computer);
  labels.set('battery', anchorAt(battery, BATTERY_FRONT));
  labels.set('computer', anchorAt(computer, COMPUTER_FRONT));
  const linear = LINEAR_SETS.map((set) => {
    const instance = mountLinear(set, shared.linear.get(set.group)!, palette);
    figure.group.add(...instance.objects);
    return instance;
  });
  labels.set('elbowActuator', linear[0].anchor);
  labels.set('ankleActuators', linear[2].anchor);
  const lugs = palette.paint('ankleActuators', 'linear3900');
  SIDE_IDS.forEach((side) =>
    figure.segment(`${side}Foot`).add(palette.use(new Mesh(shared.footLug), lugs)),
  );
  const knees: [KneeInstance, string][] = SIDE_IDS.map((side) => {
    const section = walker && side === 'right' ? shared.section : null;
    const withActuator = walker || side === 'left';
    const materials = { ...shared.kneeMaterials, section };
    const thigh = figure.segment(`${side}Thigh`);
    return [mountKnee(thigh, shared.knee, materials, palette, withActuator), `${side}KneePitch`];
  });
  if (walker) {
    const anchors = knees[0][0].anchors!;
    labels.set('kneeMotor', anchors.motor);
    labels.set('rollerScrew', anchors.screw);
    labels.set('actuatorRod', anchors.rod);
  } else {
    const bay = figure.segment('rightThigh');
    labels.set('kneeMotor', anchorAt(bay, BAY_MOTOR));
    labels.set('rollerScrew', anchorAt(bay, BAY_SCREW));
    labels.set('actuatorRod', anchorAt(bay, BAY_ROD));
  }
  labels.set('kneeLinkage', knees[0][0].linkageAnchor);
  const halo = new HaloField(
    shared.halo,
    haloEntries(knees.map(([knee], i) => ({ side: SIDE_IDS[i], actuator: knee.actuator }))),
  );
  figure.group.add(halo.mesh);
  const rightKneeHalo = halo.count - SIDE_IDS.length;
  let distance = 3;
  let last: Parameters<ModuleInstance['setState']> | null = null;
  const fixedLabels = walker
    ? undefined
    : new Map([['kneeBay' as const, anchorAt(figure.segment('rightThigh'), [0, -0.16, -0.1])]]);
  return {
    labels,
    fixedLabels,
    setState(state, robot) {
      last = [state, robot];
      linear.forEach((instance) => instance.setState(robot.skeleton));
      const sectioned =
        walker && (state.view?.forces ?? false) && robot.shell < SECTION_SHELL_BELOW;
      knees.forEach(([knee, joint]) =>
        knee.setState(robot.pose.joints[joint as 'rightKneePitch'], sectioned),
      );
      const focus = state.focus ?? 'all';
      palette.apply(focus, robot.shell, distance);
      halo.set(robot.skeleton, focus, palette.haloLevel(focus), sectioned ? rightKneeHalo : -1);
    },
    update(_delta, cameraDistance) {
      if (Math.abs(cameraDistance - distance) < 0.01 || !last) return false;
      distance = cameraDistance;
      scaleHalo(shared.halo, distance);
      palette.apply(last[0].focus ?? 'all', last[1].shell, distance);
      return false;
    },
  };
}

function frameMaterial(context: PartContext): MeshStandardMaterial {
  const colours = schemeColors(context.scheme);
  return materialOf(context, STRUCTURE_GROUP, {
    ...FINISH.machinedAluminium,
    ...FRAME_FINISH,
    color: colours.aluminium,
    vertexColors: true,
  });
}

function frameWindow(context: PartContext, { frame, on }: SectionCut): MeshStandardMaterial {
  const band = { value: new Vector2(...FRAME_WINDOW) };
  return withSection(frameMaterial(context), { frame, on, band });
}

export const buildInternals: BuildRobotModule = function* (
  context,
): Generator<void, RobotModule, void> {
  const frames = yield* frameGeometries();
  frames.forEach((geometry) => track(context, geometry));
  const drums = yield* drumBatches();
  drums.forEach(({ geometry }) => track(context, geometry));
  const knee = yield* sharedKneeShapes(context.tracker);
  Object.values(knee).forEach((geometry) => track(context, geometry));
  const linear = linearShapes(context);
  const cut = createSectionCut();
  yield;
  const shared: Shared = {
    context,
    frames,
    frame: frameMaterial(context),
    drums,
    linear,
    knee,
    kneeMaterials: {
      rod: materialOf(context, 'actuatorRod', FINISH.brightRod),
      linkage: materialOf(context, 'kneeLinkage', { ...FINISH.machinedAluminium, roughness: 0.18 }),
      section: null,
    },
    cutFrame: frameWindow(context, cut),
    section: sectionMaterials(context, cut, KNEE_SECTION_GROUPS),
    footLug: track(context, footLugGeometry()),
    battery: track(context, batteryGeometry()),
    computer: track(context, computerGeometry()),
    palettes: {
      walker: new Palette(context, 'walker'),
      unfinished: new Palette(context, 'unfinished'),
    },
    halo: createHaloShared(context, STRUCTURE_GROUP),
  };
  yield;
  return { mount: (figure) => mountFigure(shared, figure) };
};
