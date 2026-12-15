import {
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Quaternion,
  RingGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry } from 'three';
import { FULL_TURN } from '@core/math';
import type { AssemblyState } from '../../../../ids';
import { MOTORS, PROP_RADIUS_M, PROP_Y } from '../../../../model';
import { ARM_LINES } from '../frame';
import type { BoardKit } from '../kit';
import { propellerGeometry } from './blade';
import { HUB_SHARE, discMaterial } from './disc';
import type { DiscMaterial } from './disc';
import {
  SLOW_REV_S,
  bladeLead,
  crispAngles,
  discDensity,
  ghostRate,
  meanSpinning,
  tipLoad,
  turnSign,
} from './spin';

interface Slot {
  mesh: InstancedMesh;
  instance: number;
}

const DISC_SEGMENTS = 96;
const DISC_LIFT = 0.002;
const SPIN_ITEMS = 4;
const REST_OFFSET = Math.PI / 4;
const STREAK_FADE = { near: 3, far: 18 };
const UP = new Vector3(0, 1, 0);
const HIDDEN = new Matrix4().makeScale(0, 0, 0);

export const REST_ANGLES: readonly number[] = ARM_LINES.map((arm) => arm.yaw - REST_OFFSET);

function discGeometry(): BufferGeometry {
  const geometry = new RingGeometry(PROP_RADIUS_M * HUB_SHARE, PROP_RADIUS_M, DISC_SEGMENTS, 1);
  return geometry.rotateX(-Math.PI / 2).translate(0, DISC_LIFT, 0);
}

export class Propellers {
  readonly root = new Group();
  private readonly slots: Slot[] = [];
  private readonly disc: InstancedMesh;
  private readonly material: DiscMaterial;
  private readonly spin: InstancedBufferAttribute;
  private readonly fast = MOTORS.map(() => false);
  private readonly ghost = MOTORS.map(() => 0);
  private readonly rates = MOTORS.map(() => 0);
  private readonly crisp = [...REST_ANGLES];
  private readonly matrix = new Matrix4();
  private readonly turn = new Quaternion();
  private readonly position = new Vector3();
  private readonly unit = new Vector3(1, 1, 1);
  private moment = '';

  constructor(kit: BoardKit) {
    kit.roots.propellers.add(this.root);
    const meshes = new Map<number, InstancedMesh>();
    [1, -1].forEach((lead) => {
      const count = MOTORS.filter((_, index) => bladeLead(index) === lead).length;
      const geometry = kit.tracker.track(propellerGeometry(lead));
      const mesh = new InstancedMesh(
        geometry,
        kit.material('propellers', kit.finishes.blade),
        count,
      );
      mesh.frustumCulled = false;
      meshes.set(lead, mesh);
      this.root.add(mesh);
    });
    const used = new Map<number, number>();
    MOTORS.forEach((_, index) => {
      const lead = bladeLead(index);
      const instance = used.get(lead) ?? 0;
      used.set(lead, instance + 1);
      this.slots.push({ mesh: meshes.get(lead) as InstancedMesh, instance });
    });
    this.material = kit.register('propellers', discMaterial());
    const geometry = kit.tracker.track(discGeometry());
    this.spin = new InstancedBufferAttribute(
      new Float32Array(MOTORS.length * SPIN_ITEMS),
      SPIN_ITEMS,
    );
    this.spin.setUsage(DynamicDrawUsage);
    geometry.setAttribute('spin', this.spin);
    this.disc = new InstancedMesh(geometry, this.material, MOTORS.length);
    this.disc.renderOrder = 2;
    this.disc.frustumCulled = false;
    this.root.add(this.disc);
    this.writeBlades();
  }

  setState(state: AssemblyState): void {
    const { flight, phase, riderKg, motors, view } = state;
    const revs = flight.propRevPerSecond;
    const meanRev = meanSpinning(revs, revs, flight.stopped);
    const meanThrust = meanSpinning(flight.motorThrustsN, revs, flight.stopped);
    const slow = MOTORS.map((_, index) => index).filter((index) => revs[index] < SLOW_REV_S);
    const key = `${phase}:${riderKg}:${motors}`;
    if (slow.length > 0 && key !== this.moment) {
      crispAngles(slow, REST_ANGLES, { phase, riderKg, motors }).forEach((angle, index) => {
        this.crisp[index] = angle;
      });
    }
    this.moment = key;
    MOTORS.forEach((_, index) => {
      const fast = revs[index] >= SLOW_REV_S;
      const stopped = index === flight.stopped;
      if (fast && !this.fast[index]) this.ghost[index] = this.crisp[index];
      this.fast[index] = fast;
      this.rates[index] = fast ? ghostRate(revs[index], meanRev, stopped) : 0;
      const offset = index * SPIN_ITEMS;
      this.spin.array[offset] = fast ? discDensity(revs[index], meanRev, stopped) : 0;
      this.spin.array[offset + 2] = turnSign(index);
      this.spin.array[offset + 3] = tipLoad(flight.motorThrustsN[index], meanThrust);
    });
    this.material.uniforms.forces.value = view.forces ? 1 : 0;
    this.writeBlades();
  }

  update(deltaSeconds: number, cameraDistance: number): boolean {
    const span = STREAK_FADE.far - STREAK_FADE.near;
    this.material.uniforms.streaks.value = Math.min(
      Math.max((STREAK_FADE.far - cameraDistance) / span, 0),
      1,
    );
    if (!this.fast.some(Boolean)) return false;
    MOTORS.forEach((_, index) => {
      if (!this.fast[index]) return;
      const step = turnSign(index) * this.rates[index] * FULL_TURN * deltaSeconds;
      this.ghost[index] = (this.ghost[index] + step) % FULL_TURN;
    });
    this.writeGhosts();
    return true;
  }

  private writeBlades(): void {
    MOTORS.forEach((motor, index) => {
      const { mesh, instance } = this.slots[index];
      if (this.fast[index]) mesh.setMatrixAt(instance, HIDDEN);
      else mesh.setMatrixAt(instance, this.placed(motor.x, motor.z, this.crisp[index]));
      this.disc.setMatrixAt(index, this.fast[index] ? this.placed(motor.x, motor.z, 0) : HIDDEN);
    });
    new Set(this.slots.map((slot) => slot.mesh)).forEach((mesh) => {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.visible = this.slots.some((slot, index) => slot.mesh === mesh && !this.fast[index]);
    });
    this.disc.instanceMatrix.needsUpdate = true;
    this.disc.visible = this.fast.some(Boolean);
    this.writeGhosts();
  }

  private writeGhosts(): void {
    this.ghost.forEach((angle, index) => (this.spin.array[index * SPIN_ITEMS + 1] = angle));
    this.spin.needsUpdate = true;
  }

  private placed(x: number, z: number, angle: number): Matrix4 {
    this.turn.setFromAxisAngle(UP, angle);
    this.position.set(x, PROP_Y, z);
    return this.matrix.compose(this.position, this.turn, this.unit);
  }
}
