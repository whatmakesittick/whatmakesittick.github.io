import {
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import type { Object3D } from 'three';
import { smoothstep, toRadians } from '@core/math';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { SoundId } from '../../../ids';
import { PULSE_LIFE_S, PULSE_SPEED_MS, echoAges } from '../../../model/sound';
import { registered } from '../context';
import type { PartContext } from '../context';
import { PulseMaterial } from './pulseMaterial';
import type { PulseLook } from './pulseMaterial';

export interface PulseInput {
  readonly shown: boolean;
  readonly sound: SoundId;
  readonly ages: readonly number[];
  readonly target: Vector3 | null;
  readonly targetPresence: number;
}

const CAPACITY = 128;
const CAP_SEGMENTS = { around: 48, along: 10 } as const;
const CLICK_ORDER = 9;
const ECHO_ORDER = 10;
const FORWARD = new Vector3(1, 0, 0);

const CLICK: PulseLook = {
  color: '#bdf0ff',
  halfAngleRad: toRadians(27),
  arc: 2.6,
  arcPower: 6,
  rim: 1.4,
  speck: 0.9,
};

const ECHO: PulseLook = {
  color: '#ffe6b8',
  halfAngleRad: toRadians(38),
  arc: 1.5,
  arcPower: 5,
  rim: 0.7,
  speck: 0.35,
};

const TRAIL = { gap: 0.045, gain: 0.3 } as const;

const FADE = {
  inS: 0.06,
  power: 1.6,
  buzzLifeS: 0.9,
  buzzGain: 0.5,
  echoGain: 0.55,
  echoArrive: 0.85,
  minimum: 0.004,
} as const;

const FLASH = { riseS: 0.03, decayS: 0.45, buzzGain: 0.07 } as const;

function capGeometry(halfAngleRad: number): SphereGeometry {
  const geometry = new SphereGeometry(
    1,
    CAP_SEGMENTS.around,
    CAP_SEGMENTS.along,
    0,
    2 * Math.PI,
    0,
    halfAngleRad,
  );
  geometry.rotateZ(-Math.PI / 2);
  return geometry;
}

export function clickFade(age: number, buzz: boolean): number {
  const rise = smoothstep(age, 0, FADE.inS);
  const life = buzz ? FADE.buzzLifeS : PULSE_LIFE_S;
  const fall = Math.max(0, 1 - age / life) ** FADE.power;
  return rise * fall * (buzz ? FADE.buzzGain : 1);
}

export function echoFade(age: number, distanceM: number, buzz: boolean): number {
  const travelled = (age * PULSE_SPEED_MS) / Math.max(distanceM, 1e-3);
  if (travelled >= 1) return 0;
  const rise = smoothstep(age, 0, FADE.inS);
  const arrive = 1 - smoothstep(travelled, FADE.echoArrive, 1);
  return FADE.echoGain * rise * arrive * (1 - travelled) * (buzz ? FADE.buzzGain : 1);
}

export function flashFrom(echoes: readonly number[], buzz: boolean): number {
  const total = echoes.reduce(
    (sum, age) => sum + smoothstep(age, 0, FLASH.riseS) * Math.exp(-age / FLASH.decayS),
    0,
  );
  return Math.min(1, total * (buzz ? FLASH.buzzGain : 1));
}

class Rings {
  readonly mesh: InstancedMesh;
  private readonly fades: InstancedBufferAttribute;
  private readonly matrix = new Matrix4();
  private readonly scale = new Vector3();
  private count = 0;

  constructor(context: PartContext, look: PulseLook, order: number) {
    const geometry = context.tracker.track(capGeometry(look.halfAngleRad));
    this.fades = new InstancedBufferAttribute(new Float32Array(CAPACITY), 1);
    geometry.setAttribute('aFade', this.fades);
    const material = registered(context, UNDIMMED_GROUP, new PulseMaterial(look));
    this.mesh = new InstancedMesh(geometry, material, CAPACITY);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    context.tracker.track(this.mesh);
  }

  begin(): void {
    this.count = 0;
  }

  add(position: Vector3, rotation: Quaternion, radius: number, fade: number): void {
    if (fade < FADE.minimum || radius <= 0) return;
    this.put(position, rotation, radius, fade);
    this.put(position, rotation, radius * (1 - TRAIL.gap), fade * TRAIL.gain);
  }

  private put(position: Vector3, rotation: Quaternion, radius: number, fade: number): void {
    if (this.count >= CAPACITY) return;
    this.matrix.compose(position, rotation, this.scale.setScalar(radius));
    this.mesh.setMatrixAt(this.count, this.matrix);
    this.fades.setX(this.count, fade);
    this.count += 1;
  }

  end(): void {
    this.mesh.count = this.count;
    this.mesh.visible = this.count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.fades.needsUpdate = true;
  }
}

export class Pulses {
  readonly root = new Group();
  private readonly clicks: Rings;
  private readonly echoes: Rings;
  private readonly origin = new Vector3();
  private readonly beam = new Quaternion();
  private readonly back = new Quaternion();
  private readonly toward = new Vector3();
  private readonly scaleHolder = new Vector3();
  private readonly parentInverse = new Matrix4();
  private readonly local = new Matrix4();

  constructor(context: PartContext) {
    this.clicks = new Rings(context, CLICK, CLICK_ORDER);
    this.echoes = new Rings(context, ECHO, ECHO_ORDER);
    this.clicks.mesh.name = 'clicks';
    this.echoes.mesh.name = 'echoes';
    this.root.add(this.clicks.mesh, this.echoes.mesh);
  }

  show(input: PulseInput, emitter: Object3D): number {
    this.clicks.begin();
    this.echoes.begin();
    const flash = input.shown ? this.place(input, emitter) : 0;
    this.clicks.end();
    this.echoes.end();
    return flash;
  }

  private place(input: PulseInput, emitter: Object3D): number {
    const buzz = input.sound === 'buzz';
    this.emitterPose(emitter);
    input.ages.forEach((age) =>
      this.clicks.add(this.origin, this.beam, age * PULSE_SPEED_MS, clickFade(age, buzz)),
    );
    const { target } = input;
    if (!target || input.targetPresence <= 0) return 0;
    const local = this.toLocal(target);
    const distance = local.distanceTo(this.origin);
    const echoes = echoAges(input.ages, distance);
    this.back.setFromUnitVectors(FORWARD, this.toward.subVectors(this.origin, local).normalize());
    echoes.forEach((age) =>
      this.echoes.add(
        local,
        this.back,
        age * PULSE_SPEED_MS,
        echoFade(age, distance, buzz) * input.targetPresence,
      ),
    );
    return flashFrom(echoes, buzz) * input.targetPresence;
  }

  private emitterPose(emitter: Object3D): void {
    this.parentInverse.copy(this.root.matrixWorld).invert();
    this.local.multiplyMatrices(this.parentInverse, emitter.matrixWorld);
    this.local.decompose(this.origin, this.beam, this.scaleHolder);
  }

  private toLocal(world: Vector3): Vector3 {
    return world.clone().applyMatrix4(this.parentInverse);
  }
}
