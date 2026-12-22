import { CircleGeometry, Color, Float32BufferAttribute, Group, Object3D } from 'three';
import type { BufferGeometry, Mesh } from 'three';
import { lerp, smoothstep } from '@core/math';
import { meshOf } from '@core/scene/meshes';
import type { Steps } from '@core/scene/pacing';
import type { StationId } from '../../../ids';
import { MOTOR_UNIT, hingeOf } from '../../../model/layout';
import type { LinkageArm, LinkagePose, PlanePoint } from '../../../model/linkage';
import {
  CRUISE_HUB,
  DRIVE_ARM,
  DRIVE_ARM_SIDE_OFFSET_M,
  FOLLOWER_ARM,
} from '../../../model/linkage';
import type { PartContext } from '../context';
import { ARM, MAST, MOTOR, NACELLE, ROTOR } from './constants';
import type { Finishes } from './finishes';
import { internalSet, internalsGroup } from './internals';
import type { InternalSet } from './internals';
import type { PodRig } from './pods';
import { hubBand, ringProfile, skinOf, spinnerGeometry } from './pods';
import { cowlBack, mouthFront, nacelleRadius, nacelleTail } from './profiles';
import type { ShellSpec } from './shapes';
import { lathe, merge, pin, plate, rim, shell, stadium } from './shapes';

export interface InboardKit {
  readonly nacelle: BufferGeometry;
  readonly mouth: BufferGeometry;
  readonly liner: BufferGeometry;
  readonly bulkhead: BufferGeometry;
  readonly mounts: BufferGeometry;
  readonly drums: BufferGeometry;
  readonly cowl: BufferGeometry;
  readonly cowlLiner: BufferGeometry;
  readonly ring: BufferGeometry;
  readonly lip: BufferGeometry;
  readonly back: BufferGeometry;
  readonly mast: BufferGeometry;
  readonly pins: BufferGeometry;
  readonly spinner: BufferGeometry;
  readonly drive: BufferGeometry;
  readonly follower: BufferGeometry;
  readonly internals: InternalSet;
}

export interface InboardRig extends PodRig {
  readonly unit: Group;
  readonly drive: readonly Object3D[];
  readonly follower: Object3D;
}

const CORNER = 0.004;
const COWL_FRONT_WIDTH = MOTOR_UNIT.radius - MOTOR.ringRadius + 0.004;
const CLEVIS_TOP: PlanePoint = [0.05, 0.245];
const CLEVIS_WIDTH = 0.05;
const CLEVIS_THICKNESS = 0.008;
const C2_PIN_RADIUS = 0.018;
const BOLTS = [0.3, 0.7] as const;
const BOLT_HEIGHT = 0.005;
const BOSS_SHARE = 0.68;
const SLOT_SHARE = 0.34;
const BEVEL = 0.003;
const LIFT = 0.004;
const STEEL = '#d5d8dc';

function cowlRadius(axial: number): number {
  const joined = nacelleRadius(axial + CRUISE_HUB[0]);
  if (axial <= -MOTOR_UNIT.behindHub) return joined;
  const share = smoothstep(axial, -MOTOR_UNIT.behindHub, MOTOR.ringBack);
  return lerp(nacelleRadius(CRUISE_HUB[0] - MOTOR_UNIT.behindHub), MOTOR_UNIT.radius, share);
}

const NACELLE_SHELL: ShellSpec = {
  rows: NACELLE.rows,
  columns: NACELLE.columns,
  back: () => nacelleTail(),
  front: mouthFront,
  radius: nacelleRadius,
};

const LINER: ShellSpec = {
  ...NACELLE_SHELL,
  rows: 8,
  back: () => NACELLE.bulkheadAt,
  inset: NACELLE.liner,
  inward: true,
};

const COWL: ShellSpec = {
  rows: 10,
  columns: NACELLE.columns,
  back: cowlBack,
  front: () => MOTOR.ringBack,
  radius: cowlRadius,
};

function between(from: PlanePoint, to: PlanePoint, width: number, thickness: number, z: number) {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const geometry = plate(stadium(length, width), thickness, 0);
  geometry.rotateZ(Math.atan2(to[1] - from[1], to[0] - from[0]));
  return geometry.translate(from[0], from[1], z);
}

function coupler(point: PlanePoint): PlanePoint {
  return [point[0], point[1]];
}

function mastGeometry(): BufferGeometry {
  const low: PlanePoint = [-MOTOR_UNIT.behindHub + 0.02, MAST.lowRoot];
  const high: PlanePoint = [-MOTOR_UNIT.behindHub + 0.02, MAST.highRoot];
  const drive = coupler(DRIVE_ARM.pin);
  const follower = coupler(FOLLOWER_ARM.pin);
  const parts = [-1, 1].flatMap((side) => {
    const z = side * MAST.railZ;
    return [
      between(low, drive, MAST.railWidth, MAST.railThickness, z),
      between(high, follower, MAST.railWidth, MAST.railThickness, z),
      between(drive, follower, MAST.railWidth * 1.4, MAST.railThickness, z),
      between(low, high, MAST.railWidth, MAST.railThickness, z),
    ];
  });
  return merge(parts);
}

function pinsGeometry(): BufferGeometry {
  const reach = DRIVE_ARM_SIDE_OFFSET_M + ARM.driveThickness;
  const c1 = pin(MAST.pinRadius, -reach, reach).translate(DRIVE_ARM.pin[0], DRIVE_ARM.pin[1], 0);
  const c2 = pin(C2_PIN_RADIUS, -MAST.railZ - 0.015, MAST.railZ + 0.015).translate(
    FOLLOWER_ARM.pin[0],
    FOLLOWER_ARM.pin[1],
    0,
  );
  return merge([c1, c2]);
}

export interface ArmTones {
  readonly face: string;
  readonly edge: string;
}

function painted(geometry: BufferGeometry, tones: readonly string[]): BufferGeometry {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry;
  const count = plain.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  const tone = new Color();
  const groups =
    geometry.groups.length > 0 ? geometry.groups : [{ start: 0, count, materialIndex: 0 }];
  groups.forEach(({ start, count: length, materialIndex = 0 }) => {
    tone.set(tones[Math.min(materialIndex, tones.length - 1)]);
    for (let i = start; i < start + length; i += 1) tone.toArray(colors, i * 3);
  });
  plain.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return plain;
}

function armGeometry(arm: LinkageArm, width: number, thickness: number, tones: ArmTones) {
  const { length } = arm;
  const boss = width * BOSS_SHARE;
  const parts = [
    painted(plate(stadium(length, width, width * SLOT_SHARE), thickness, BEVEL), [
      tones.face,
      tones.edge,
    ]),
  ];
  [0, length].forEach((x) => {
    parts.push(
      painted(pin(boss, -thickness / 2 - LIFT, thickness / 2 + LIFT, 20).translate(x, 0, 0), [
        tones.edge,
        tones.face,
      ]),
    );
    parts.push(
      painted(
        pin(boss * 0.45, -thickness / 2 - LIFT * 3, thickness / 2 + LIFT * 3, 12).translate(
          x,
          0,
          0,
        ),
        [STEEL],
      ),
    );
  });
  BOLTS.forEach((share) =>
    [-1, 1].forEach((side) =>
      parts.push(
        painted(
          pin(ARM.boltRadius, 0, BOLT_HEIGHT, 8).translate(
            length * share,
            0,
            side > 0 ? thickness / 2 : -thickness / 2 - BOLT_HEIGHT,
          ),
          [STEEL],
        ),
      ),
    ),
  );
  return merge(parts);
}

function mountsGeometry(): BufferGeometry {
  const g2 = coupler(FOLLOWER_ARM.ground);
  const reach = DRIVE_ARM_SIDE_OFFSET_M + ARM.driveThickness;
  return merge([
    ...[-1, 1].map((side) =>
      between(g2, CLEVIS_TOP, CLEVIS_WIDTH, CLEVIS_THICKNESS, side * ARM.clevisZ),
    ),
    pin(C2_PIN_RADIUS, -ARM.clevisZ - 0.008, ARM.clevisZ + 0.008).translate(g2[0], g2[1], 0),
    pin(MAST.pinRadius, -reach, reach).translate(DRIVE_ARM.ground[0], DRIVE_ARM.ground[1], 0),
  ]);
}

function drumsGeometry(): BufferGeometry {
  const [x, y] = DRIVE_ARM.ground;
  return merge(
    [-1, 1].map((side) =>
      pin(ARM.drumRadius, side * ARM.drumFrom, side * ARM.drumTo, 20).translate(x, y, 0),
    ),
  );
}

export function* inboardKit(drive: ArmTones, follower: ArmTones): Steps<InboardKit> {
  const nacelle = shell(NACELLE_SHELL);
  const mouth = rim(NACELLE_SHELL, mouthFront, NACELLE.liner);
  const liner = shell(LINER);
  const bulkhead = new CircleGeometry(nacelleRadius(NACELLE.bulkheadAt) - NACELLE.liner, 32)
    .rotateY(Math.PI / 2)
    .translate(NACELLE.bulkheadAt, 0, 0);
  yield;
  const cowl = merge([shell(COWL), rim(COWL, () => MOTOR.ringBack, COWL_FRONT_WIDTH)]);
  const cowlLiner = merge([
    shell({ ...COWL, inset: NACELLE.liner, inward: true }),
    rim(COWL, COWL.back, NACELLE.liner, true),
  ]);
  const ring = lathe(
    ringProfile(-ROTOR.hubBack, MOTOR.ringBack + CORNER, MOTOR.ringRadius, MOTOR.spinnerRadius),
    ROTOR.lathe,
  );
  const lip = merge([
    hubBand(MOTOR.ringBack + CORNER, MOTOR.ringRadius + CORNER),
    hubBand(-ROTOR.hubBack, MOTOR.spinnerRadius),
  ]);
  const back = new CircleGeometry(MOTOR.plateRadius, 28)
    .rotateY(-Math.PI / 2)
    .translate(-MOTOR_UNIT.behindHub, 0, 0);
  yield;
  return {
    nacelle,
    mouth,
    liner,
    bulkhead,
    mounts: mountsGeometry(),
    drums: drumsGeometry(),
    cowl,
    cowlLiner,
    ring,
    lip,
    back,
    mast: mastGeometry(),
    pins: pinsGeometry(),
    spinner: spinnerGeometry(MOTOR_UNIT.noseAhead + ROTOR.noseStretch, MOTOR.spinnerRadius),
    drive: armGeometry(DRIVE_ARM, ARM.driveWidth, ARM.driveThickness, drive),
    follower: armGeometry(FOLLOWER_ARM, ARM.followerWidth, ARM.followerThickness, follower),
    internals: internalSet(MOTOR_UNIT.radius),
  };
}

export function buildInboard(
  context: PartContext,
  finishes: Finishes,
  kit: InboardKit,
  station: StationId,
  disc: Mesh,
): InboardRig {
  const mesh = (geometry: BufferGeometry, material: Parameters<typeof meshOf>[2]) =>
    meshOf(context, geometry, material);
  const root = new Group();
  root.position.set(...hingeOf(station));
  const nacelle = mesh(kit.nacelle, finishes.paint('inboard'));
  const liner = mesh(kit.liner, finishes.get('bay'));
  const unit = new Group();
  const hub = new Object3D();
  const cowl = mesh(kit.cowl, finishes.paint('inboard'));
  const ring = mesh(kit.ring, finishes.get('ring'));
  const motor = internalsGroup(context, finishes, kit.internals, ['motor']);
  const cowlLiner = mesh(kit.cowlLiner, finishes.get('bay'));
  const cables = new Group();
  unit.add(
    hub,
    disc,
    cowl,
    ring,
    motor,
    cowlLiner,
    mesh(kit.lip, finishes.get('lip')),
    mesh(kit.back, finishes.get('ring')),
    mesh(kit.spinner, finishes.get('spinner')),
    mesh(kit.mast, finishes.get('mast')),
    mesh(kit.pins, finishes.get('steel')),
  );
  const drive = [-1, 1].map((side) => {
    const arm = mesh(kit.drive, finishes.get('drive'));
    arm.position.set(DRIVE_ARM.ground[0], DRIVE_ARM.ground[1], side * DRIVE_ARM_SIDE_OFFSET_M);
    return arm;
  });
  const follower = mesh(kit.follower, finishes.get('follower'));
  follower.position.set(FOLLOWER_ARM.ground[0], FOLLOWER_ARM.ground[1], 0);
  const electronics = internalsGroup(context, finishes, kit.internals, ['dark', 'cooler']);
  electronics.position.set(NACELLE.bulkheadAt - 0.05, 0, 0);
  const bulkhead = mesh(kit.bulkhead, finishes.get('bay'));
  root.add(
    nacelle,
    liner,
    unit,
    follower,
    electronics,
    cables,
    bulkhead,
    mesh(kit.mouth, finishes.get('lip')),
    mesh(kit.mounts, finishes.get('mast')),
    mesh(kit.drums, finishes.get('ring')),
    ...drive,
  );
  return {
    station,
    root,
    hub,
    unit,
    drive,
    follower,
    cables,
    skins: [
      skinOf(nacelle),
      skinOf(cowl),
      skinOf(ring),
      skinOf(liner, true),
      skinOf(cowlLiner, true),
      skinOf(bulkhead, true),
    ],
    internals: [motor, electronics],
  };
}

export function poseInboard(rig: InboardRig, pose: LinkagePose, tiltRadians: number): void {
  rig.unit.position.set(pose.hub[0], pose.hub[1], 0);
  rig.unit.rotation.z = tiltRadians;
  rig.drive.forEach((arm) => {
    arm.rotation.z = pose.armAngles[0];
  });
  rig.follower.rotation.z = pose.armAngles[1];
}
