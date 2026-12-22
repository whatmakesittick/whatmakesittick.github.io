import {
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Object3D,
  Quaternion,
  Vector3,
} from 'three';
import type { MeshStandardMaterial } from 'three';
import { FULL_TURN } from '@core/math';
import type { Point } from '../../../ids';
import { BAY } from '../../../model/layout';
import { FITTED_KNEE_RAD, kneeLinkage } from '../../../model/knee';
import {
  NUT_BORE,
  ROLLER_COUNT,
  ROLLER_ORBIT,
  ROLLER_RADIUS,
  SCREW_HEAD_LENGTH,
  SCREW_RADIUS,
} from './actuatorShapes';
import type { SectionCut } from './cut';
import { withSection } from './cut';
import { KNEE_ROD_LENGTH } from './kneeShapes';
import type { KneeShapes } from './kneeShapes';
import { HOUSING_CAP } from './materials';
import type { Palette } from './paint';

export interface SectionMaterials {
  readonly cut: SectionCut;
  readonly stator: MeshStandardMaterial;
  readonly windings: MeshStandardMaterial;
  readonly rotor: MeshStandardMaterial;
  readonly bearings: MeshStandardMaterial;
  readonly nut: MeshStandardMaterial;
  readonly roller: MeshStandardMaterial;
  readonly screw: MeshStandardMaterial;
  readonly rod: MeshStandardMaterial;
}

export interface KneeAnchors {
  readonly motor: Object3D;
  readonly screw: Object3D;
  readonly rod: Object3D;
}

export interface KneeInstance {
  readonly anchors: KneeAnchors;
  readonly linkage: Object3D;
  readonly actuator: Object3D | null;
  setState(kneeRad: number, sectioned: boolean): void;
}

export interface ActuatorAssembly {
  readonly group: Group;
  readonly housing: Mesh;
  readonly anchors: KneeAnchors;
  set(length: number, turns: number, open: boolean): void;
}

const ORBIT_SHARE = NUT_BORE / (NUT_BORE + SCREW_RADIUS);
const SPIN_SHARE = ROLLER_ORBIT / ROLLER_RADIUS;
const ROLLER_CENTRE = KNEE_ROD_LENGTH - SCREW_HEAD_LENGTH / 2;
const FITTED = kneeLinkage(FITTED_KNEE_RAD);

const UP = new Vector3(0, 1, 0);
const ONE = new Vector3(1, 1, 1);
const spin = new Quaternion();
const spot = new Vector3();
const roller = new Matrix4();

function pitch(from: Point, to: Point): number {
  return Math.atan2(to[2] - from[2], to[1] - from[1]);
}

const FITTED_ROCKER = pitch(FITTED.rockerPivot, FITTED.couplerPin);

export function anchorAt(parent: Object3D, at: Point): Object3D {
  const anchor = new Object3D();
  anchor.position.set(...at);
  parent.add(anchor);
  return anchor;
}

function turnRollers(rollers: InstancedMesh, nutAngle: number, length: number): void {
  const orbit = nutAngle * ORBIT_SHARE;
  const own = orbit * SPIN_SHARE;
  const y = -length + ROLLER_CENTRE;
  for (let i = 0; i < ROLLER_COUNT; i += 1) {
    const angle = orbit + (i / ROLLER_COUNT) * FULL_TURN;
    spot.set(Math.cos(angle) * ROLLER_ORBIT, y, -Math.sin(angle) * ROLLER_ORBIT);
    spin.setFromAxisAngle(UP, own + (i / ROLLER_COUNT) * FULL_TURN);
    rollers.setMatrixAt(i, roller.compose(spot, spin, ONE));
  }
  rollers.instanceMatrix.needsUpdate = true;
}

export function buildActuator(
  shapes: KneeShapes,
  housing: Mesh,
  rodMaterial: MeshStandardMaterial,
  section: SectionMaterials | null,
): ActuatorAssembly {
  const group = new Group();
  const rodGroup = new Group();
  const rod = new Mesh(shapes.rod, section ? section.rod : rodMaterial);
  rodGroup.add(rod);
  group.add(housing, rodGroup);
  const anchors = {
    motor: anchorAt(housing, [0, -0.1, 0]),
    screw: anchorAt(housing, [0, -0.09, 0]),
    rod: anchorAt(rod, [0, 0.04, 0]),
  };
  if (!section) {
    return { group, housing, anchors, set: (length) => (rodGroup.position.y = -length) };
  }
  const spinning = new Group();
  spinning.add(new Mesh(shapes.rotor, section.rotor), new Mesh(shapes.nut, section.nut));
  spinning.add(anchors.screw);
  const rollers = new InstancedMesh(shapes.roller, section.roller, ROLLER_COUNT);
  rollers.instanceMatrix.setUsage(DynamicDrawUsage);
  rollers.frustumCulled = false;
  const fixed = (['stator', 'windings', 'bearings'] as const).map(
    (layer) => new Mesh(shapes[layer], section[layer]),
  );
  const head = new Mesh(shapes.screwHead, section.screw);
  group.add(spinning, rollers, ...fixed);
  rodGroup.add(head);
  const inner = [spinning, rollers, head, ...fixed];
  const { uSectionFrame, uSectionOn } = section.cut;
  const refresh = () => uSectionFrame.value.copy(group.matrixWorld).invert();
  [housing, rod, ...inner].forEach((object) => (object.onBeforeRender = refresh));
  return {
    group,
    housing,
    anchors,
    set(length, turns, open) {
      rodGroup.position.y = -length;
      uSectionOn.value = open ? 1 : 0;
      inner.forEach((object) => (object.visible = open));
      const nutAngle = turns * FULL_TURN;
      spinning.rotation.y = nutAngle;
      turnRollers(rollers, nutAngle, length);
    },
  };
}

export function mountKnee(
  thigh: Group,
  shapes: KneeShapes,
  linkageMaterial: MeshStandardMaterial,
  rodMaterial: MeshStandardMaterial,
  section: SectionMaterials | null,
  palette: Palette,
  withActuator: boolean,
): KneeInstance {
  const rocker = new Mesh(shapes.rocker, linkageMaterial);
  const coupler = new Mesh(shapes.coupler, linkageMaterial);
  thigh.add(rocker, coupler);
  const linkage = anchorAt(rocker, [0, 0, -0.01]);
  const paint = palette.paint('kneeMotor', 'linear8000', !!section);
  if (section) {
    [paint.tone, paint.grey].forEach((material) => withSection(material, section.cut, HOUSING_CAP));
  }
  const housing = palette.use(new Mesh(shapes.housing), paint);
  const actuator = buildActuator(shapes, housing, rodMaterial, section);
  actuator.group.position.set(...BAY.upperPin);
  if (withActuator) thigh.add(actuator.group);
  return {
    anchors: actuator.anchors,
    linkage,
    actuator: withActuator ? actuator.group : null,
    setState(kneeRad, sectioned) {
      const knee = kneeLinkage(kneeRad);
      rocker.position.set(...knee.rockerPivot);
      rocker.rotation.x = pitch(knee.rockerPivot, knee.couplerPin) - FITTED_ROCKER;
      coupler.position.set(...knee.couplerPin);
      coupler.rotation.x = pitch(knee.shinPin, knee.couplerPin);
      if (!withActuator) return;
      actuator.group.rotation.x = pitch(knee.rodPin, BAY.upperPin);
      actuator.set(knee.actuatorLength, knee.screwTurns, sectioned);
    },
  };
}
