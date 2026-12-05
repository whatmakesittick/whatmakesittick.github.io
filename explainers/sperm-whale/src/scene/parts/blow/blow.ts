import { Color, Group, Vector3 } from 'three';
import { clamp, smoothstep, toRadians } from '@core/math';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { BlowReading } from '../../../ids';
import { BLOW_DURATION_S } from '../../../model/dive';
import { registered } from '../context';
import type { PartContext } from '../context';
import { hash01, seededRandom } from './seeded';
import { SizedPointCloud, createSizedPointMaterial } from './sizedPoints';

const JET = {
  elevationRad: toRadians(48),
  leftwardRad: toRadians(28),
  speedMs: 8.5,
  spreadRad: toRadians(16),
  dragPerS: 2.1,
  emitS: 0.9,
  emitPower: 1.7,
  weakening: 0.45,
} as const;

const PLUME = {
  diffuseM: 0.55,
  riseMs: 0.22,
  sagMs2: 0.9,
  heavyShare: 0.35,
  lifeS: [1.5, 3.4],
  fadeInS: 0.08,
  endFade: [0.82, 1],
  sizeM: 0.55,
  growPerS: 1.5,
  alpha: 0.42,
  shadeLow: 0.74,
  shadeHeightM: 3,
} as const;

const SEED = 0x5eed;
const BLOW_POINT_SIZE = 1;
const BLOW_ORDER = 8;
const SPRAY_TINT = '#f3f7fa';
const VARIANT_SPREAD = 0.25;

interface Particle {
  readonly emit: number;
  readonly speed: number;
  readonly coneAngle: number;
  readonly coneTurn: number;
  readonly drift: Vector3;
  readonly heavy: boolean;
  readonly life: number;
  readonly size: number;
}

export interface BlowSample {
  readonly position: Vector3;
  size: number;
  alpha: number;
}

function jetAxis(): Vector3 {
  const level = Math.cos(JET.elevationRad);
  return new Vector3(
    level * Math.cos(JET.leftwardRad),
    Math.sin(JET.elevationRad),
    -level * Math.sin(JET.leftwardRad),
  );
}

const AXIS = jetAxis();
const WIND = new Vector3(-0.45, 0, -0.18);
const SIDE = new Vector3().crossVectors(AXIS, new Vector3(0, 1, 0)).normalize();
const OTHER = new Vector3().crossVectors(SIDE, AXIS).normalize();

function makeParticles(count: number): Particle[] {
  const random = seededRandom(SEED);
  return Array.from({ length: count }, () => {
    const emit = random() ** JET.emitPower;
    const drift = new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize();
    return {
      emit,
      speed: (0.5 + 0.5 * random()) * (1 - JET.weakening * emit),
      coneAngle: JET.spreadRad * Math.sqrt(random()),
      coneTurn: 2 * Math.PI * random(),
      drift,
      heavy: random() < PLUME.heavyShare,
      life: PLUME.lifeS[0] + (PLUME.lifeS[1] - PLUME.lifeS[0]) * random(),
      size: 0.55 + 0.9 * random(),
    };
  });
}

export function sampleParticle(
  particle: Particle,
  reading: BlowReading,
  scale: number,
  out: BlowSample,
): BlowSample {
  const seconds = reading.progress * BLOW_DURATION_S;
  const age = seconds - particle.emit * JET.emitS;
  if (age <= 0) {
    out.alpha = 0;
    return out;
  }
  const variant = 1 + VARIANT_SPREAD * (hash01(reading.index, particle.coneTurn) - 0.5);
  const turn = particle.coneTurn + reading.index;
  const lean = Math.sin(particle.coneAngle);
  const direction = out.position
    .copy(AXIS)
    .multiplyScalar(Math.cos(particle.coneAngle))
    .addScaledVector(SIDE, lean * Math.cos(turn))
    .addScaledVector(OTHER, lean * Math.sin(turn));
  const reach =
    ((JET.speedMs * particle.speed * variant) / JET.dragPerS) * (1 - Math.exp(-JET.dragPerS * age));
  const sag = particle.heavy ? 0.5 * PLUME.sagMs2 * age * age : -PLUME.riseMs * age;
  direction
    .multiplyScalar(reach)
    .addScaledVector(particle.drift, PLUME.diffuseM * Math.sqrt(age))
    .addScaledVector(WIND, age);
  direction.y -= sag;
  direction.multiplyScalar(scale);
  const fadeIn = smoothstep(age, 0, PLUME.fadeInS);
  const fadeOut = 1 - smoothstep(age, particle.life * 0.35, particle.life);
  const ending = 1 - smoothstep(reading.progress, PLUME.endFade[0], PLUME.endFade[1]);
  out.alpha = PLUME.alpha * fadeIn * fadeOut * ending;
  out.size = PLUME.sizeM * scale * particle.size * (1 + PLUME.growPerS * age);
  return out;
}

export class Blow {
  readonly root = new Group();
  private readonly cloud: SizedPointCloud;
  private readonly particles: Particle[];
  private readonly scale: number;
  private readonly tint = new Color(SPRAY_TINT);
  private readonly sample: BlowSample = { position: new Vector3(), size: 0, alpha: 0 };

  constructor(context: PartContext, name: string, count: number, scale: number) {
    this.scale = scale;
    this.particles = makeParticles(count);
    const material = registered(
      context,
      UNDIMMED_GROUP,
      createSizedPointMaterial(context.textures.dot, BLOW_POINT_SIZE),
    );
    this.cloud = new SizedPointCloud(count, material, BLOW_ORDER);
    context.tracker.track({ dispose: () => this.cloud.dispose() });
    this.root.name = name;
    this.root.add(this.cloud.points);
    this.root.visible = false;
  }

  show(reading: BlowReading | null, waterlineY: number): void {
    this.root.visible = reading !== null;
    if (!reading) return;
    const { tint, sample } = this;
    this.particles.forEach((particle, index) => {
      sampleParticle(particle, reading, this.scale, sample);
      const { position } = sample;
      const above = position.y > waterlineY;
      const shade =
        PLUME.shadeLow + (1 - PLUME.shadeLow) * clamp(position.y / PLUME.shadeHeightM, 0, 1);
      this.cloud.setPoint(index, position.x, position.y, position.z);
      this.cloud.setSize(index, sample.size);
      this.cloud.setColor(
        index,
        tint.r * shade,
        tint.g * shade,
        tint.b * shade,
        above ? sample.alpha : 0,
      );
    });
    this.cloud.commit();
  }
}
