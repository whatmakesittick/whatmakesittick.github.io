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
import type { BufferGeometry, MeshStandardMaterial } from 'three';
import { BAY } from '../../../model/layout';
import type { KneeGeometry } from '../../../model/knee';
import { FITTED_KNEE_RAD, kneeLinkage } from '../../../model/knee';
import { ROLLER_ORBIT, SECTION } from './actuatorShapes';
import type { SectionCut } from './cut';
import { withSection } from './cut';
import { KNEE_ROD_LENGTH } from './kneeShapes';
import { CAP } from './materials';
import type { KneeShapes } from './kneeShapes';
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

export interface KneeMaterials {
  readonly rod: MeshStandardMaterial;
  readonly linkage: MeshStandardMaterial;
  readonly section: SectionMaterials | null;
}

export interface KneeAnchors {
  readonly motor: Object3D;
  readonly screw: Object3D;
  readonly rod: Object3D;
  readonly linkage: Object3D;
}

export interface KneeInstance {
  readonly anchors: KneeAnchors | null;
  readonly linkageAnchor: Object3D;
  readonly actuator: Object3D | null;
  setState(kneeRad: number, sectioned: boolean): void;
}

const FULL_TURN = Math.PI * 2;
const NUT_RADIUS = SECTION.nutBore;
const ORBIT_SHARE = NUT_RADIUS / (NUT_RADIUS + SECTION.screwRadius);
const SPIN_SHARE = ROLLER_ORBIT / SECTION.rollerRadius;
const ROLLER_CENTRE = KNEE_ROD_LENGTH - SECTION.headLength / 2;
const FITTED = kneeLinkage(FITTED_KNEE_RAD);

const UP = new Vector3(0, 1, 0);
const spin = new Quaternion();
const spot = new Vector3();
const roller = new Matrix4();
const ONE = new Vector3(1, 1, 1);

function tilt(fromY: number, fromZ: number, toY: number, toZ: number): number {
  return Math.atan2(-(toZ - fromZ), -(toY - fromY));
}

function planarAngle(y: number, z: number): number {
  return Math.atan2(z, y);
}

const FITTED_ROCKER = planarAngle(
  FITTED.couplerPin[1] - FITTED.rockerPivot[1],
  FITTED.couplerPin[2] - FITTED.rockerPivot[2],
);

function mesh(geometry: BufferGeometry, material: MeshStandardMaterial): Mesh {
  return new Mesh(geometry, material);
}

function placeLinkage(rocker: Object3D, coupler: Object3D, knee: KneeGeometry): void {
  const [, py, pz] = knee.rockerPivot;
  const [, cy, cz] = knee.couplerPin;
  const [, sy, sz] = knee.shinPin;
  rocker.position.set(0, py, pz);
  rocker.rotation.x = planarAngle(cy - py, cz - pz) - FITTED_ROCKER;
  coupler.position.set(0, cy, cz);
  coupler.rotation.x = tilt(cy, cz, sy, sz);
}

function sectionParts(shapes: KneeShapes, section: SectionMaterials, actuator: Group, rod: Group) {
  const spinning = new Group();
  spinning.add(mesh(shapes.rotor, section.rotor), mesh(shapes.nut, section.nut));
  const rollers = new InstancedMesh(shapes.roller, section.roller, SECTION.rollerCount);
  rollers.instanceMatrix.setUsage(DynamicDrawUsage);
  rollers.frustumCulled = false;
  const fixed = [
    mesh(shapes.stator, section.stator),
    mesh(shapes.windings, section.windings),
    mesh(shapes.bearings, section.bearings),
  ];
  const head = mesh(shapes.screwHead, section.screw);
  actuator.add(spinning, rollers, ...fixed);
  rod.add(head);
  const inner: Object3D[] = [spinning, rollers, head, ...fixed];
  return { spinning, rollers, inner };
}

function turnRollers(rollers: InstancedMesh, nutAngle: number, length: number): void {
  const orbit = nutAngle * ORBIT_SHARE;
  const own = orbit * SPIN_SHARE;
  const y = -length + ROLLER_CENTRE;
  for (let i = 0; i < SECTION.rollerCount; i += 1) {
    const angle = orbit + (i / SECTION.rollerCount) * FULL_TURN;
    spot.set(Math.cos(angle) * ROLLER_ORBIT, y, -Math.sin(angle) * ROLLER_ORBIT);
    spin.setFromAxisAngle(UP, own + (i / SECTION.rollerCount) * FULL_TURN);
    rollers.setMatrixAt(i, roller.compose(spot, spin, ONE));
  }
  rollers.instanceMatrix.needsUpdate = true;
}

export interface ActuatorAssembly {
  readonly group: Group;
  readonly housing: Mesh;
  readonly rod: Mesh;
  readonly anchors: KneeAnchors;
  set(length: number, turns: number, open: boolean): void;
}

export function buildActuator(
  shapes: KneeShapes,
  housing: Mesh,
  rodMaterial: MeshStandardMaterial,
  section: SectionMaterials | null,
): ActuatorAssembly {
  const group = new Group();
  const rodGroup = new Group();
  const rod = mesh(shapes.rod, section ? section.rod : rodMaterial);
  rodGroup.add(rod);
  group.add(housing, rodGroup);
  const parts = section ? sectionParts(shapes, section, group, rodGroup) : null;
  const anchors: KneeAnchors = {
    motor: anchorAt(housing, [0, -0.1, 0]),
    screw: anchorAt(parts ? parts.spinning : housing, [0, -0.09, 0]),
    rod: anchorAt(rod, [0, 0.04, 0]),
    linkage: new Object3D(),
  };
  if (section) {
    const refresh = () => section.cut.frame.value.copy(group.matrixWorld).invert();
    [housing, rod, ...(parts?.inner ?? [])].forEach((object) => {
      object.onBeforeRender = refresh;
    });
  }
  return {
    group,
    housing,
    rod,
    anchors,
    set(length, turns, open) {
      rodGroup.position.y = -length;
      if (!parts || !section) return;
      section.cut.on.value = open ? 1 : 0;
      parts.inner.forEach((object) => (object.visible = open));
      const nutAngle = turns * FULL_TURN;
      parts.spinning.rotation.y = nutAngle;
      turnRollers(parts.rollers, nutAngle, length);
    },
  };
}

function anchorAt(parent: Object3D, at: [number, number, number]): Object3D {
  const anchor = new Object3D();
  anchor.position.set(...at);
  parent.add(anchor);
  return anchor;
}

export function mountKnee(
  thigh: Group,
  shapes: KneeShapes,
  materials: KneeMaterials,
  palette: Palette,
  withActuator: boolean,
): KneeInstance {
  const rocker = mesh(shapes.rocker, materials.linkage);
  const coupler = mesh(shapes.coupler, materials.linkage);
  thigh.add(rocker, coupler);
  const linkageAnchor = anchorAt(rocker, [0, 0, -0.01]);
  const section = materials.section;
  const paint = palette.paint('kneeMotor', 'linear8000', section ? 'cut' : 'whole');
  if (section) {
    [paint.tone, paint.grey].forEach((material) => withSection(material, section.cut, CAP.housing));
  }
  const housing = palette.use(new Mesh(shapes.housing), paint);
  const actuator = buildActuator(shapes, housing, materials.rod, section);
  actuator.group.position.set(...BAY.upperPin);
  if (withActuator) thigh.add(actuator.group);
  return {
    anchors: withActuator ? { ...actuator.anchors, linkage: linkageAnchor } : null,
    linkageAnchor,
    actuator: withActuator ? actuator.group : null,
    setState(kneeRad, sectioned) {
      const knee = kneeLinkage(kneeRad);
      placeLinkage(rocker, coupler, knee);
      if (!withActuator) return;
      const [, uy, uz] = BAY.upperPin;
      actuator.group.rotation.x = tilt(uy, uz, knee.rodPin[1], knee.rodPin[2]);
      actuator.set(knee.actuatorLength, knee.screwTurns, sectioned);
    },
  };
}
