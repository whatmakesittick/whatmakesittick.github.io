import {
  BoxGeometry,
  Group,
  Object3D,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry, Material, Mesh } from 'three';
import type { Steps } from '@core/scene/pacing';
import { SEGMENT_IDS } from '../ids';
import type { Point, SegmentId } from '../ids';
import { BAY, FIXTURE, PART, PART_ROD_EYE } from '../model/layout';
import { FOOT, SEGMENT_ENDS } from '../model/skeleton';
import { schemeColors } from '../theme';
import type { HumanoidRobotColors } from '../theme';
import type { MaterialGroup, PartContext } from './parts/context';
import { materialOf, meshOf } from './parts/context';
import type {
  BodyLabelId,
  EffectsPart,
  FixedLabelId,
  PartBuilders,
  RobotFigure,
  RobotsPart,
  SparePart,
  WorldPart,
} from './parts/types';
import { applySkeleton } from './pose';

type Section = readonly [width: number, depth: number];
type LabelPlace = readonly [segment: SegmentId, local: Point];

const HALF = 0.5;
const FLOOR_WIDTH_M = 8;
const FLOOR_LENGTH_M = 12;
const FLOOR_CENTRE_Z = -2.5;
const HOIST_LABEL_LIFT_M = 0.15;
const CROSSBAR_HEIGHT_M = 0.08;
const CRADLE_SIZE: Point = [0.36, 0.05, 0.24];
const ROD_LENGTH_M = PART.eyeToEye - PART.housingLength;
const PRESSURE_RADIUS_M = 0.025;
const MASS_RADIUS_M = 0.03;
const GROUND_FORCE_LIFT_M = 0.15;
const SPHERE_SEGMENTS = 12;
const UP = new Vector3(0, 1, 0);
const FINGER_SECTION: Section = [0.015, 0.015];
const LIMB_SECTIONS: Readonly<Partial<Record<string, Section>>> = {
  UpperArm: [0.08, 0.08],
  Forearm: [0.07, 0.07],
  Hand: [0.03, 0.08],
  Thigh: [0.13, 0.13],
  Shin: [0.09, 0.09],
  Foot: [FOOT.width, FOOT.toeHingeZ - FOOT.heelZ],
  Toe: [FOOT.width, 0.02],
};
const CENTRAL_SECTIONS: Readonly<Partial<Record<SegmentId, Section>>> = {
  pelvis: [0.3, 0.2],
  chest: [0.36, 0.242],
  neck: [0.07, 0.07],
  head: [0.152, 0.18],
};

const BODY_LABEL_PLACES: Readonly<Record<BodyLabelId, LabelPlace>> = {
  head: ['head', [0, 0.12, 0.08]],
  neck: ['neck', [0, 0.035, 0.03]],
  chest: ['chest', [0, 0.3, 0.13]],
  battery: ['chest', [0, 0.22, 0.05]],
  computer: ['chest', [0, 0.12, 0.05]],
  shoulderActuator: ['rightUpperArm', [-0.03, 0, 0]],
  elbowActuator: ['rightUpperArm', [0, -0.16, -0.035]],
  forearmActuators: ['rightForearm', [0, -0.12, 0.03]],
  wristActuator: ['rightForearm', [0, -0.22, 0]],
  cables: ['rightHand', [0, -0.04, 0.02]],
  hand: ['rightHand', [-0.02, -0.06, 0]],
  fingertips: ['rightIndex3', [0, -0.02, 0]],
  hipActuator: ['rightThigh', [-0.06, -0.04, 0]],
  kneeMotor: ['rightThigh', [0, -0.14, -0.065]],
  rollerScrew: ['rightThigh', [0, -0.24, -0.06]],
  actuatorRod: ['rightThigh', [0, -0.33, -0.05]],
  kneeLinkage: ['rightThigh', [0, -0.38, -0.08]],
  ankleActuators: ['rightShin', [0, -0.2, -0.05]],
  foot: ['rightFoot', [0, -0.1, 0.06]],
  toe: ['rightToe', [0, 0, 0.03]],
};

function limbName(id: SegmentId): string {
  return id.replace(/^(right|left)/, '');
}

function sectionOf(id: SegmentId): Section {
  const central = CENTRAL_SECTIONS[id];
  if (central) return central;
  const name = limbName(id);
  return LIMB_SECTIONS[name] ?? FINGER_SECTION;
}

function segmentGroup(id: SegmentId): MaterialGroup {
  const name = limbName(id);
  if (id === 'head' || id === 'neck') return id;
  if (id === 'pelvis' || id === 'chest') return 'chest';
  if (name === 'UpperArm') return 'shoulderActuator';
  if (name === 'Forearm') return 'forearmActuators';
  if (name === 'Thigh') return 'hipActuator';
  if (name === 'Shin') return 'ankleActuators';
  if (name === 'Foot') return 'foot';
  if (name === 'Toe') return 'toe';
  return 'hand';
}

function segmentGeometry(id: SegmentId): BufferGeometry {
  const [x, y, z] = SEGMENT_ENDS[id];
  const length = Math.hypot(x, y, z);
  const [width, depth] = sectionOf(id);
  const geometry = new BoxGeometry(width, length, depth);
  const direction = new Vector3(x, y, z).normalize();
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(UP, direction));
  return geometry.translate(x * HALF, y * HALF, z * HALF);
}

function anchorAt(parent: Object3D, [x, y, z]: Point): Object3D {
  const anchor = new Object3D();
  anchor.position.set(x, y, z);
  parent.add(anchor);
  return anchor;
}

function boxMesh(context: PartContext, size: Point, material: Material, at: Point): Mesh {
  const mesh = meshOf(context, new BoxGeometry(...size), material);
  mesh.position.set(...at);
  return mesh;
}

function figure(
  context: PartContext,
  geometries: ReadonlyMap<SegmentId, BufferGeometry>,
  color: string,
): RobotFigure {
  const group = new Group();
  const segments = new Map<SegmentId, Object3D>();
  const materials = new Map<MaterialGroup, Material>();
  const materialFor = (tone: MaterialGroup): Material => {
    const material = materials.get(tone) ?? materialOf(context, tone, { color });
    materials.set(tone, material);
    return material;
  };
  SEGMENT_IDS.forEach((id) => {
    const segment = new Group();
    const geometry = geometries.get(id);
    if (geometry) segment.add(meshOf(context, geometry, materialFor(segmentGroup(id))));
    segments.set(id, segment);
    group.add(segment);
  });
  const bodyLabels = new Map<BodyLabelId, Object3D>(
    (Object.keys(BODY_LABEL_PLACES) as BodyLabelId[]).map((part) => {
      const [segment, local] = BODY_LABEL_PLACES[part];
      return [part, anchorAt(segments.get(segment) ?? group, local)];
    }),
  );
  return { group, segments, bodyLabels };
}

function* placeholderRobots(context: PartContext): Steps<RobotsPart> {
  const colors: HumanoidRobotColors = schemeColors(context.scheme);
  const geometries = new Map(SEGMENT_IDS.map((id) => [id, segmentGeometry(id)]));
  geometries.forEach((geometry) => context.tracker.track(geometry));
  const walker = figure(context, geometries, colors.shell);
  yield;
  const unfinished = figure(context, geometries, colors.aluminium);
  const group = new Group();
  group.add(walker.group, unfinished.group);
  const thigh = unfinished.segments.get('rightThigh') ?? unfinished.group;
  const head = unfinished.segments.get('head') ?? unfinished.group;
  const [x, y, z] = BAY.upperPin;
  const labels = new Map<FixedLabelId, Object3D>([
    ['kneeBay', anchorAt(thigh, [x, y + PART_ROD_EYE[1] * HALF, z])],
    ['lightStrip', anchorAt(head, BODY_LABEL_PLACES.head[1])],
  ]);
  return {
    group,
    labels,
    walker,
    unfinished,
    setState({ reading }) {
      applySkeleton(walker.segments, reading.skeleton);
      applySkeleton(unfinished.segments, reading.unfinished.skeleton);
    },
    update: () => false,
    dispose: () => undefined,
  };
}

function* placeholderWorld(context: PartContext): Steps<WorldPart> {
  const colors = schemeColors(context.scheme);
  const group = new Group();
  const floor = meshOf(
    context,
    new PlaneGeometry(FLOOR_WIDTH_M, FLOOR_LENGTH_M),
    materialOf(context, 'backdrop', { color: colors.hallFloor }),
  );
  floor.rotation.x = -Math.PI * HALF;
  floor.position.z = FLOOR_CENTRE_Z;
  group.add(floor);
  yield;
  const steel = materialOf(context, 'fixture', { color: colors.fixtureSteel });
  const hoist = materialOf(context, 'fixture', { color: colors.hoistOrange });
  const { postX, postZ, postHeight, postWidth, hoistCentre, hoistSize, cradleTopY } = FIXTURE;
  ([-1, 1] as const).forEach((side) =>
    group.add(
      boxMesh(context, [postWidth, postHeight, postWidth], steel, [
        side * postX,
        postHeight * HALF,
        postZ,
      ]),
    ),
  );
  const crossbar: Point = [2 * postX + postWidth, CROSSBAR_HEIGHT_M, postWidth];
  group.add(
    boxMesh(context, crossbar, steel, [0, postHeight - CROSSBAR_HEIGHT_M * HALF, postZ]),
    boxMesh(context, hoistSize, hoist, hoistCentre),
    boxMesh(context, CRADLE_SIZE, steel, [0, cradleTopY - CRADLE_SIZE[1] * HALF, postZ]),
    boxMesh(context, [FIXTURE.plateWidth, FIXTURE.plateThickness, FIXTURE.plateDepth], steel, [
      0,
      FIXTURE.plateThickness * HALF,
      postZ,
    ]),
  );
  const [hx, hy, hz] = hoistCentre;
  return {
    group,
    labels: new Map<FixedLabelId, Object3D>([
      ['fixture', anchorAt(group, [hx, hy - HOIST_LABEL_LIFT_M, hz])],
    ]),
    setState: () => undefined,
    update: () => false,
    floorAt: () => 0,
    dispose: () => undefined,
  };
}

function* placeholderSpare(context: PartContext): Steps<SparePart> {
  const colors = schemeColors(context.scheme);
  const group = new Group();
  const housing = materialOf(context, 'spareActuator', { color: colors.satinBlack });
  const rod = materialOf(context, 'spareActuator', { color: colors.aluminium });
  group.add(
    boxMesh(
      context,
      [PART.housingDiameter, PART.housingLength, PART.housingDiameter],
      housing,
      [0, 0, 0],
    ),
    boxMesh(context, [PART.rodDiameter, ROD_LENGTH_M, PART.rodDiameter], rod, [
      0,
      PART_ROD_EYE[1] + ROD_LENGTH_M * HALF,
      0,
    ]),
  );
  yield;
  return {
    group,
    labels: new Map<FixedLabelId, Object3D>([['spareActuator', anchorAt(group, [0, 0, 0])]]),
    setState({ reading }) {
      group.position.set(...reading.fit.part.position);
      group.quaternion.set(...reading.fit.part.quaternion);
    },
    update: () => false,
    dispose: () => undefined,
  };
}

function* placeholderEffects(context: PartContext): Steps<EffectsPart> {
  const colors = schemeColors(context.scheme);
  const group = new Group();
  const sphere = (tone: MaterialGroup, radius: number, color: string): Mesh =>
    meshOf(
      context,
      new SphereGeometry(radius, SPHERE_SEGMENTS, SPHERE_SEGMENTS),
      materialOf(context, tone, { color }),
    );
  const pressure = sphere('pressurePoint', PRESSURE_RADIUS_M, colors.centreOfPressure);
  const mass = sphere('centreOfMass', MASS_RADIUS_M, colors.centreOfMass);
  group.add(pressure, mass);
  const ground = anchorAt(pressure, [0, GROUND_FORCE_LIFT_M, 0]);
  yield;
  const labels = new Map<FixedLabelId, Object3D>([
    ['pressurePoint', pressure],
    ['centreOfMass', mass],
    ['groundForce', ground],
  ]);
  return {
    group,
    labels,
    setState({ reading, view }) {
      group.visible = view.forces;
      pressure.position.set(...reading.balance.cop);
      mass.position.set(...reading.balance.com);
    },
    update: () => false,
    dispose: () => undefined,
  };
}

export const PLACEHOLDER_BUILDERS: PartBuilders = {
  world: placeholderWorld,
  robots: placeholderRobots,
  spare: placeholderSpare,
  effects: placeholderEffects,
};
