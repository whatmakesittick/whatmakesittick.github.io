import { Mesh, Vector2 } from 'three';
import type { Object3D } from 'three';
import { STRUCTURE_GROUP } from '@core/scene/materials';
import type { ActuatorFocus, Point, SegmentId } from '../../../ids';
import { SIDE_IDS } from '../../../ids';
import { schemeColors } from '../../../theme';
import { FINISH } from '../../finishes';
import { materialOf } from '../context';
import type { BodyLabelId } from '../types';
import type { BuildRobotModule, RobotModule } from '../robot/kit';
import { LINEAR, housingGeometry, rodGeometry } from './actuatorShapes';
import { createSectionCut, withSection } from './cut';
import { KNEE_SECTION_GROUPS, sectionMaterials } from './materials';
import {
  BATTERY_FRONT,
  COMPUTER_FRONT,
  batteryGeometry,
  computerGeometry,
  drumBatches,
} from './drums';
import { openFromOutside } from '../world/xray';
import { bayCheekGeometry, bayThighGeometry, footLugGeometry, frameGeometries } from './frame';
import { createHalos } from './halo';
import { haloEntries } from './haloEntries';
import { anchorAt, mountKnee } from './knee';
import { sharedKneeShapes } from './kneeShapes';
import { LINEAR_SETS, mountLinear } from './linear';
import { palette, wakeOf, waveAt } from './paint';

const FRAME_FINISH = { roughness: 0.36, envMapIntensity: 0.7 } as const;
const CUT_SEGMENT = 'rightThigh';
const WAKE_HALO = 0.55;
const FRAME_WINDOW = [-0.36, 0.03] as const;
const BAY_LABELS: readonly [BodyLabelId, Point][] = [
  ['kneeMotor', [0, -0.16, -0.055]],
  ['rollerScrew', [0, -0.14, -0.058]],
  ['actuatorRod', [0, -0.3, -0.04]],
];
const BAY_ANCHOR: Point = [0, -0.27, -0.1];
const DRUM_LABELS: Readonly<Record<string, readonly [BodyLabelId, Point]>> = {
  'chest|shoulderActuator|rotary110': ['shoulderActuator', [-0.183, 0.391, 0.045]],
  'pelvis|hipActuator|rotary180': ['hipActuator', [-0.09, 0, -0.07]],
};

export const buildInternals: BuildRobotModule = function* (context): Generator<void, RobotModule> {
  const { tracker } = context;
  const frames = yield* frameGeometries();
  const bayThigh = tracker.track(bayThighGeometry());
  const bayCheek = tracker.track(bayCheekGeometry());
  yield;
  const drums = yield* drumBatches();
  const shapes = yield* sharedKneeShapes(tracker);
  [...frames.values(), ...drums.map(({ geometry }) => geometry), ...Object.values(shapes)].forEach(
    (geometry) => tracker.track(geometry),
  );
  const linearShapes = LINEAR_SETS.map(({ group, design, rodLength }) => {
    const size = LINEAR[design];
    return {
      housing: tracker.track(housingGeometry(size)),
      rod: tracker.track(rodGeometry(size, rodLength)),
      rodMaterial: materialOf(context, group, FINISH.brightRod),
      housingLength: size.length,
    };
  });
  const cut = createSectionCut();
  yield;
  const frameMaterial = () =>
    materialOf(context, STRUCTURE_GROUP, {
      ...FINISH.machinedAluminium,
      ...FRAME_FINISH,
      color: schemeColors(context.scheme).aluminium,
      vertexColors: true,
    });
  const frame = frameMaterial();
  const kneeRod = materialOf(context, 'actuatorRod', FINISH.brightRod);
  const linkage = materialOf(context, 'kneeLinkage', {
    ...FINISH.machinedAluminium,
    roughness: 0.18,
  });
  const cutFrame = withSection(frameMaterial(), {
    ...cut,
    uSectionBand: { value: new Vector2(...FRAME_WINDOW) },
  });
  const section = sectionMaterials(context, cut, KNEE_SECTION_GROUPS);
  const footLug = tracker.track(footLugGeometry());
  const units = [
    ['battery', tracker.track(batteryGeometry()), FINISH.batteryHousing, BATTERY_FRONT],
    ['computer', tracker.track(computerGeometry()), FINISH.computerHousing, COMPUTER_FRONT],
  ] as const;
  const palettes = {
    walker: palette(context, 'walker'),
    unfinished: palette(context, 'unfinished'),
  };
  const halos = createHalos(context);
  yield;
  return {
    mount(figure) {
      const paints = palettes[figure.role];
      const walker = figure.role === 'walker';
      const labels = new Map<BodyLabelId, Object3D>();
      const label = (id: BodyLabelId, parent: Object3D, at: Point) =>
        labels.set(id, anchorAt(parent, at));
      frames.forEach((geometry, id) => {
        const bay = id === CUT_SEGMENT;
        const mesh = new Mesh(
          bay && !walker ? bayThigh : geometry,
          bay && walker ? cutFrame : frame,
        );
        if (bay && !walker) mesh.add(openFromOutside(new Mesh(bayCheek, frameMaterial())));
        figure.segment(id as SegmentId).add(mesh);
      });
      drums.forEach(({ key, geometry, segment, group, design }) => {
        const drum = paints.use(new Mesh(geometry), paints.paint(group, design));
        figure.segment(segment).add(drum);
        const found = DRUM_LABELS[key];
        if (found) label(found[0], drum, found[1]);
      });
      units.forEach(([id, geometry, finish, front]) => {
        const unit = new Mesh(geometry, materialOf(context, id, finish));
        figure.segment('chest').add(unit);
        label(id, unit, front);
      });
      const linear = LINEAR_SETS.map((set, i) => {
        const instance = mountLinear(set, linearShapes[i], paints);
        figure.group.add(...instance.objects);
        return instance;
      });
      labels.set('elbowActuator', linear[0].anchor).set('ankleActuators', linear[2].anchor);
      const lugs = paints.paint('ankleActuators', 'linear3900');
      SIDE_IDS.forEach((side) =>
        figure.segment(`${side}Foot`).add(paints.use(new Mesh(footLug), lugs)),
      );
      const knees = SIDE_IDS.map((side) =>
        mountKnee(
          figure.segment(`${side}Thigh`),
          shapes,
          linkage,
          kneeRod,
          walker && side === 'right' ? section : null,
          paints,
          walker || side === 'left',
        ),
      );
      const bay = figure.segment('rightThigh');
      if (walker) {
        const { motor, screw, rod } = knees[0].anchors;
        labels.set('kneeMotor', motor).set('rollerScrew', screw).set('actuatorRod', rod);
      } else {
        BAY_LABELS.forEach(([id, at]) => label(id, bay, at));
      }
      labels.set('kneeLinkage', knees[0].linkage);
      const entries = haloEntries(knees.map(({ actuator }) => actuator));
      const halo = halos.field(entries);
      figure.group.add(halo.mesh);
      const rightKneeHalo = entries.length - SIDE_IDS.length;
      let distance = 3;
      let focus: ActuatorFocus = 'all';
      let shell = 0;
      let wake = 0;
      let ready = false;
      return {
        labels,
        fixedLabels: walker ? undefined : new Map([['kneeBay', anchorAt(bay, BAY_ANCHOR)]]),
        setState(state, robot) {
          linear.forEach((instance) => instance.setState(robot.skeleton));
          const sectioned = walker && (state.section ?? false);
          knees.forEach((knee, i) =>
            knee.setState(robot.pose.joints[`${SIDE_IDS[i]}KneePitch`], sectioned),
          );
          focus = state.focus ?? 'all';
          shell = robot.shell;
          wake = wakeOf(state.reading);
          ready = true;
          paints.apply(focus, shell, distance, wake);
          const wave =
            walker || focus !== 'all'
              ? undefined
              : (reach: number) => waveAt(wake, reach) * WAKE_HALO;
          halo.set(
            robot.skeleton,
            focus,
            paints.haloLevel(focus),
            sectioned ? rightKneeHalo : -1,
            wave,
          );
        },
        update(_delta, cameraDistance) {
          if (Math.abs(cameraDistance - distance) < 0.01 || !ready) return false;
          distance = cameraDistance;
          halos.scale(distance);
          paints.apply(focus, shell, distance, wake);
          return false;
        },
      };
    },
  };
};
