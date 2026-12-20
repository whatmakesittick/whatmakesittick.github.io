import { Group, Mesh, Object3D } from 'three';
import type { FixedLabelId } from '../types';
import type { BuildSpare, SparePart } from '../types';
import { PART } from '../../../model/layout';
import { FINISH } from '../../finishes';
import { materialOf } from '../context';
import { bindEnvironment } from '../robot/environment';
import { createSectionCut, withSection } from './cut';
import { buildActuator } from './knee';
import { sharedKneeShapes } from './kneeShapes';
import { sectionMaterials } from './materials';
import { LINEAR } from './actuatorShapes';
import { lathe, merged } from './shapes';

const GROUP = 'spareActuator';
const WINDOW_LOW = -0.16;
const WINDOW_HIGH = -0.045;
const LABEL_AT = [0, -0.1, 0.045] as const;
const BAND_HEIGHT = 0.007;
const BAND_PROUD = 0.0007;
const BAND_CENTRES = [-0.026, -PART.housingLength + 0.008] as const;

function anodisedBands() {
  const radius = LINEAR.linear8000.radius + BAND_PROUD;
  const inner = radius - 0.003;
  return merged(
    BAND_CENTRES.map((y) =>
      lathe(
        [
          [inner, y - BAND_HEIGHT / 2],
          [radius, y - BAND_HEIGHT / 2],
          [radius, y + BAND_HEIGHT / 2],
          [inner, y + BAND_HEIGHT / 2],
        ],
        40,
      ),
    ),
  );
}

export const buildSpare: BuildSpare = function* (context): Generator<void, SparePart, void> {
  const shapes = yield* sharedKneeShapes(context.tracker);
  Object.values(shapes).forEach((geometry) => context.tracker.track(geometry));
  const cut = createSectionCut(WINDOW_LOW, WINDOW_HIGH);
  const section = sectionMaterials(context, cut, { motor: GROUP, screw: GROUP, rod: GROUP });
  const black = withSection(
    materialOf(context, GROUP, { ...FINISH.satinBlack, metalness: 0.35, roughness: 0.42 }),
    cut,
  );
  const actuator = buildActuator(shapes, new Mesh(shapes.housing, black), section.rod, section);
  const bands = context.tracker.track(anodisedBands());
  const edge = materialOf(context, GROUP, { ...FINISH.machinedAluminium, roughness: 0.22 });
  actuator.housing.add(new Mesh(bands, edge));
  actuator.group.position.set(0, PART.housingLength / 2, 0);
  const group = new Group();
  const part = new Group();
  part.add(actuator.group);
  group.add(part);
  const anchor = new Object3D();
  anchor.position.set(...LABEL_AT);
  actuator.housing.add(anchor);
  bindEnvironment(group, context.environment);
  yield;
  return {
    group,
    labels: new Map<FixedLabelId, Object3D>([['spareActuator', anchor]]),
    setState(state) {
      const { fit, unfinished } = state.reading;
      part.position.set(...fit.part.position);
      part.quaternion.set(...fit.part.quaternion);
      const knee = fit.fitted ? unfinished.knee : null;
      const length = knee ? knee.actuatorLength : PART.eyeToEye;
      actuator.set(length, knee ? knee.screwTurns : 0, fit.fitted);
    },
    update: () => false,
    dispose: () => undefined,
  };
};
