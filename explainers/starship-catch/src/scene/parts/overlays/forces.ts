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
const ARROW = { shaft: 1.3, head: 3.4, headLength: 10, segments: 16 } as const;
const CLEARANCE = BOOSTER.radius + BOOSTER.finSpan + 1;
const SIDE_GAP = 2.8;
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

const ARM_ARROW_SCALE = 0.45;

const CATCH_LIFT: Readonly<Record<VehicleId, number>> = {
  booster: BOOSTER.finHinge + BOOSTER.finDepth * HALF - BOOSTER.catchHeight,
  ship: SHIP.fitting.width,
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
  private readonly base = new Vector3();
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
    this.base.copy(this.centre).addScaledVector(this.toward, CLEARANCE * unit);
    const beside = (sign: number) =>
      this.point.copy(this.base).addScaledVector(this.side, sign * SIDE_GAP * unit);
    this.place(0, this.base, DOWN, forces.weight * perWeight, unit);
    this.place(1, beside(-1), this.air, forces.air * perWeight, unit);
    this.place(2, beside(1), this.axis, forces.engines * perWeight, unit);
    CATCH_SIDES.forEach((sign, index) => {
      const lifted = VEHICLE_CATCH_HEIGHT[vehicle.id] + CATCH_LIFT[vehicle.id];
      this.point.set(...vehicleAxisPoint(vehicle, lifted));
      this.point.z += sign * CATCH_REACH[vehicle.id];
      this.place(3 + index, this.point, UP, forces.arms * perWeight, unit * ARM_ARROW_SCALE);
    });
    this.anchor.position.copy(this.base).addScaledVector(DOWN, forces.weight * perWeight);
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
