import { Vector3 } from 'three';
import { smoothstep, toRadians } from '@core/math';
import { seededRandom } from '@core/random';
import type { BlowReading } from '../../../ids';
import { BLOW_DURATION_S } from '../../../model/dive';
import { hash01 } from './seeded';

const JET = {
  elevationRad: toRadians(47),
  leftwardRad: toRadians(37),
  speedMs: 10,
  spreadRad: toRadians(15),
  dragPerS: 2.1,
  emitS: 0.9,
  emitPower: 1.7,
  weakening: 0.45,
} as const;

const PLUME = {
  diffuseM: 0.45,
  riseMs: 0.22,
  sagMs2: 0.9,
  heavyShare: 0.35,
  lifeS: [1.5, 3.4],
  fadeInS: 0.08,
  endFade: [0.82, 1],
  minAgeS: 0.05,
} as const;

const PUFF = {
  baseWidthM: [0.4, 0.7],
  growth: 1.2,
  alpha: [0.65, 0.95],
  edgeThinning: 0.65,
  coreBoost: 0.9,
  ageThinning: 0.55,
  coreReachM: 1.8,
  stretchS: 0.3,
  maxStretchM: 3.5,
} as const;

const SEED = 0x5eed;
const VARIANT_SPREAD = 0.25;
const WIND = new Vector3(-0.45, 0, -0.18);
const UP = new Vector3(0, 1, 0);
const heading = new Vector3();

export interface Particle {
  readonly emit: number;
  readonly speed: number;
  readonly coneAngle: number;
  readonly coneTurn: number;
  readonly drift: Vector3;
  readonly heavy: boolean;
  readonly life: number;
  readonly width: number;
  readonly density: number;
  readonly noiseSeed: number;
}

export interface BlowSample {
  readonly position: Vector3;
  readonly stretch: Vector3;
  width: number;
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
const SIDE = new Vector3().crossVectors(AXIS, UP).normalize();
const OTHER = new Vector3().crossVectors(SIDE, AXIS).normalize();

function between(range: readonly [number, number] | readonly number[], share: number): number {
  return range[0] + (range[1] - range[0]) * share;
}

export function makeParticles(count: number): Particle[] {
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
      life: between(PLUME.lifeS, random()),
      width: between(PUFF.baseWidthM, random()),
      density: between(PUFF.alpha, random()),
      noiseSeed: random(),
    };
  });
}

function launchDirection(particle: Particle, index: number, out: Vector3): Vector3 {
  const turn = particle.coneTurn + index;
  const lean = Math.sin(particle.coneAngle);
  return out
    .copy(AXIS)
    .multiplyScalar(Math.cos(particle.coneAngle))
    .addScaledVector(SIDE, lean * Math.cos(turn))
    .addScaledVector(OTHER, lean * Math.sin(turn));
}

function fallSpeed(particle: Particle, age: number): number {
  return particle.heavy ? PLUME.sagMs2 * age : -PLUME.riseMs;
}

function fallDistance(particle: Particle, age: number): number {
  return particle.heavy ? 0.5 * PLUME.sagMs2 * age * age : -PLUME.riseMs * age;
}

function writePosition(
  particle: Particle,
  direction: Vector3,
  launch: number,
  age: number,
  out: Vector3,
): Vector3 {
  const reach = (launch / JET.dragPerS) * (1 - Math.exp(-JET.dragPerS * age));
  out
    .copy(direction)
    .multiplyScalar(reach)
    .addScaledVector(particle.drift, PLUME.diffuseM * Math.sqrt(age))
    .addScaledVector(WIND, age);
  out.y -= fallDistance(particle, age);
  return out;
}

function writeVelocity(
  particle: Particle,
  direction: Vector3,
  launch: number,
  age: number,
  out: Vector3,
): Vector3 {
  const settled = Math.max(age, PLUME.minAgeS);
  out
    .copy(direction)
    .multiplyScalar(launch * Math.exp(-JET.dragPerS * age))
    .addScaledVector(particle.drift, (0.5 * PLUME.diffuseM) / Math.sqrt(settled))
    .add(WIND);
  out.y -= fallSpeed(particle, age);
  return out;
}

function writeAlpha(
  particle: Particle,
  reading: BlowReading,
  age: number,
  distanceM: number,
): number {
  const fadeIn = smoothstep(age, 0, PLUME.fadeInS);
  const fadeOut = 1 - smoothstep(age, particle.life * 0.2, particle.life);
  const thinning = 1 - PUFF.ageThinning * Math.min(age / particle.life, 1);
  const ending = 1 - smoothstep(reading.progress, PLUME.endFade[0], PLUME.endFade[1]);
  const edge = 1 - PUFF.edgeThinning * (particle.coneAngle / JET.spreadRad) ** 2;
  const core = 1 + PUFF.coreBoost * Math.exp(-distanceM / PUFF.coreReachM);
  return particle.density * edge * core * thinning * fadeIn * fadeOut * ending;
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
  const launch = JET.speedMs * particle.speed * variant;
  const direction = launchDirection(particle, reading.index, heading);
  writePosition(particle, direction, launch, age, out.position);
  const distanceM = out.position.length();
  out.position.multiplyScalar(scale);
  writeVelocity(particle, direction, launch, age, out.stretch);
  out.stretch.multiplyScalar(PUFF.stretchS * scale).clampLength(0, PUFF.maxStretchM * scale);
  out.width = particle.width * scale * (1 + PUFF.growth * Math.min(age / particle.life, 1));
  out.alpha = writeAlpha(particle, reading, age, distanceM);
  return out;
}
