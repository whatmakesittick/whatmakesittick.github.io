import {
  Color,
  ConeGeometry,
  CylinderGeometry,
  Matrix4,
  Object3D,
  Quaternion,
  Vector3,
} from 'three';
import type { BufferGeometry, InstancedMesh } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import type { AssemblyState, VehicleId } from '../../../ids';
import {
  BOOSTER,
  BOOSTER_PROFILE,
  SHIP,
  SHIP_PROFILE,
  VEHICLE_CATCH_HEIGHT,
  VEHICLE_HEIGHT,
  boosterTime,
  shipTime,
} from '../../../model';
import type { DescentProfile } from '../../../model';
import { THEME } from '../../../theme';
import { vehicleAxisPoint } from '../../pose';
import { instancedOf, materialOf, namedGroup } from '../context';
import type { PartContext } from '../context';

const SPAN_PER_WEIGHT = 0.3;
const ARROW = { shaft: 1, head: 2.6, headLength: 8, segments: 16 } as const;
const BODY_GAP = 1;
const LANE_GAP = 2 * ARROW.head + 1;
const OUTWARD = 0.25;
const SHORTEST_FULL = 2 * ARROW.headLength;
const TURN_EPSILON = 1e-4;
const HALF = 0.5;
const FINISH = {
  color: '#ffffff',
  emissive: '#ffffff',
  emissiveIntensity: 0.28,
  roughness: 0.55,
  metalness: 0,
};
const TINTS = [THEME.weight, THEME.air, THEME.flame, THEME.armForce, THEME.armForce];
const CATCH_SIDES = [1, -1] as const;
const UP = new Vector3(0, 1, 0);
const DOWN = new Vector3(0, -1, 0);
const SOUTH = new Vector3(0, 0, 1);

const MOTION: Readonly<Record<VehicleId, [DescentProfile, (phase: number) => number]>> = {
  booster: [BOOSTER_PROFILE, boosterTime],
  ship: [SHIP_PROFILE, shipTime],
};

const ARM_ARROW_SCALE = 0.12;
const ARM_SIDE_GAP = 0.6;

const CLEARANCE: Readonly<Record<VehicleId, number>> = {
  booster: BOOSTER.radius + BOOSTER.finSpan + BODY_GAP,
  ship: SHIP.radius + SHIP.aftFlaps.span + BODY_GAP,
};

const ARM_OFFSET: Readonly<Record<VehicleId, number>> = {
  booster: BOOSTER.finWidth * HALF + ARM_SIDE_GAP,
  ship: SHIP.fitting.width * HALF + ARM_SIDE_GAP,
};

const CATCH_REACH: Readonly<Record<VehicleId, number>> = {
  booster: (BOOSTER.catchBlock.inner + BOOSTER.catchBlock.outer) * HALF,
  ship: (SHIP.fitting.inner + SHIP.fitting.outer) * HALF,
};

function tintGlow(shader: { fragmentShader: string }): void {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <emissivemap_fragment>',
    '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;',
  );
}

export class ForceArrows {
  readonly root = namedGroup('forceArrows');
  readonly anchor = new Object3D();
  private readonly shafts: InstancedMesh;
  private readonly heads: InstancedMesh;
  private readonly centre = new Vector3();
  private readonly axis = new Vector3();
  private readonly toward = new Vector3();
  private readonly camera = new Vector3();
  private readonly side = new Vector3();
  private readonly radial = new Vector3();
  private readonly tangent = new Vector3();
  private readonly lanes = { left: 0, right: 0 };
  private readonly air = new Vector3();
  private readonly point = new Vector3();
  private readonly tip = new Vector3();
  private readonly turn = new Quaternion();
  private readonly size = new Vector3();
  private readonly matrix = new Matrix4();
  private state: AssemblyState | null = null;

  constructor(context: PartContext) {
    const material = chainShaderPatch(
      materialOf(context, 'forceArrows', FINISH),
      'tintGlow',
      tintGlow,
    );
    const instanced = (geometry: BufferGeometry) => {
      const mesh = instancedOf(context, geometry, material, TINTS.length);
      mesh.frustumCulled = false;
      TINTS.forEach((tint, index) => mesh.setColorAt(index, new Color(tint)));
      this.root.add(mesh);
      return mesh;
    };
    this.shafts = instanced(
      new CylinderGeometry(ARROW.shaft, ARROW.shaft, 1, ARROW.segments).translate(0, HALF, 0),
    );
    this.heads = instanced(
      new ConeGeometry(ARROW.head, ARROW.headLength, ARROW.segments).translate(
        0,
        ARROW.headLength * HALF,
        0,
      ),
    );
    this.root.add(this.anchor);
  }

  setState(state: AssemblyState): void {
    this.state = state;
    this.layout();
  }

  update(camera: Vector3): boolean {
    if (!this.root.visible || camera.distanceToSquared(this.camera) === 0) return false;
    const before = this.side.clone();
    this.camera.copy(camera);
    this.layout();
    return before.distanceToSquared(this.side) > TURN_EPSILON;
  }

  private layout(): void {
    if (!this.state) return;
    const { phase, run, view } = this.state;
    const { vehicle, forces } = run;
    this.root.visible = view.forces && vehicle.visible;
    if (!this.root.visible) return;
    const height = VEHICLE_HEIGHT[vehicle.id];
    const unit = height / BOOSTER.height;
    const perWeight = SPAN_PER_WEIGHT * height;
    const [profile, runTime] = MOTION[vehicle.id];
    const angle = profile.angleAt(runTime(phase));
    this.centre.set(...vehicleAxisPoint(vehicle, height * HALF));
    this.axis.set(-Math.sin(vehicle.tilt), Math.cos(vehicle.tilt), 0);
    this.air.set(Math.sin(angle), Math.cos(angle), 0);
    this.aimAtCamera();
    this.lanes.left = 0;
    this.lanes.right = 0;
    const clearance = CLEARANCE[vehicle.id];
    const weight = forces.weight * perWeight;
    this.besideBody(0, DOWN, weight, unit, clearance);
    this.anchor.position.copy(this.point).addScaledVector(DOWN, weight);
    this.besideBody(1, this.air, forces.air * perWeight, unit, clearance);
    this.besideBody(2, this.axis, forces.engines * perWeight, unit, clearance);
    this.tangent.set(Math.cos(vehicle.tilt), Math.sin(vehicle.tilt), 0);
    CATCH_SIDES.forEach((sign, index) => {
      this.radial.set(0, 0, sign);
      const outward = this.radial.dot(this.side) * this.tangent.dot(this.side) < 0 ? -1 : 1;
      this.point.set(...vehicleAxisPoint(vehicle, VEHICLE_CATCH_HEIGHT[vehicle.id]));
      this.point.addScaledVector(this.radial, CATCH_REACH[vehicle.id]);
      this.point.addScaledVector(this.tangent, outward * ARM_OFFSET[vehicle.id]);
      this.place(3 + index, this.point, UP, forces.arms * perWeight, unit * ARM_ARROW_SCALE);
    });
    this.shafts.instanceMatrix.needsUpdate = true;
    this.heads.instanceMatrix.needsUpdate = true;
  }

  private aimAtCamera(): void {
    this.toward.subVectors(this.camera, this.centre);
    this.toward.addScaledVector(this.axis, -this.toward.dot(this.axis));
    if (this.toward.lengthSq() < TURN_EPSILON) this.toward.copy(SOUTH);
    this.toward.normalize();
    this.side.crossVectors(this.axis, this.toward).normalize();
  }

  private besideBody(
    index: number,
    direction: Vector3,
    length: number,
    unit: number,
    clearance: number,
  ): void {
    const sign = direction.dot(this.side) > OUTWARD ? 1 : -1;
    const lane = sign > 0 ? this.lanes.right : this.lanes.left;
    if (length > 0) {
      if (sign > 0) this.lanes.right += 1;
      else this.lanes.left += 1;
    }
    const offset = sign * (clearance + lane * LANE_GAP * unit);
    this.point.copy(this.centre).addScaledVector(this.side, offset);
    this.place(index, this.point, direction, length, unit);
  }

  private place(index: number, origin: Vector3, direction: Vector3, length: number, unit: number) {
    const scale = unit * Math.min(1, length / (SHORTEST_FULL * unit));
    const headLength = ARROW.headLength * scale;
    this.turn.setFromUnitVectors(UP, direction);
    this.size.set(scale, Math.max(length - headLength, 0), scale);
    this.shafts.setMatrixAt(index, this.matrix.compose(origin, this.turn, this.size));
    const tip = this.tip.copy(origin).addScaledVector(direction, length - headLength);
    this.heads.setMatrixAt(index, this.matrix.compose(tip, this.turn, this.size.setScalar(scale)));
  }
}
