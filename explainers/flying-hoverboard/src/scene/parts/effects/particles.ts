import { FULL_TURN, lerp } from '@core/math';
import { between, signed } from '../world/noise';
import type { Random } from '../world/noise';
import { DOWNWASH } from './constants';
import type { KindSpec } from './constants';

const SHEET_MIDDLE = 0.5;

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  strength: number;
  size: number;
  floor: number;
  seed: number;
}

export interface Emitter {
  centreX: number;
  centreZ: number;
  radiusX: number;
  radiusZ: number;
  surfaceY: number;
  strength: number;
  lean: number;
  backBias: number;
}

export function deadParticle(): Particle {
  return {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    age: 1,
    life: 0,
    strength: 0,
    size: 1,
    floor: 0,
    seed: 0,
  };
}

export function isAlive(particle: Particle): boolean {
  return particle.age < particle.life;
}

function emissionAngle(spec: KindSpec, emitter: Emitter, random: Random): number {
  let angle = random() * FULL_TURN;
  if (spec.sheets > 0) {
    const sheet = Math.floor(random() * spec.sheets);
    const jitter = signed(random) * DOWNWASH.sheetJitter;
    angle = ((sheet + SHEET_MIDDLE) / spec.sheets + jitter) * FULL_TURN;
  }
  const forward = Math.cos(angle);
  if (forward > 0 && random() < emitter.backBias * forward) angle = Math.PI - angle;
  return angle;
}

export function emitParticle(
  particle: Particle,
  spec: KindSpec,
  emitter: Emitter,
  random: Random,
): void {
  const angle = emissionAngle(spec, emitter, random);
  const ringX = Math.cos(angle) * emitter.radiusX;
  const ringZ = Math.sin(angle) * emitter.radiusZ;
  const reach = Math.hypot(ringX, ringZ);
  const spread = between(random, ...DOWNWASH.spread);
  const speed = between(random, ...spec.outward) * lerp(DOWNWASH.speedFloor, 1, emitter.strength);
  particle.x = emitter.centreX + ringX * spread;
  particle.z = emitter.centreZ + ringZ * spread;
  particle.y = emitter.surfaceY + between(random, ...spec.lift);
  particle.vx = (ringX / reach) * speed + emitter.lean;
  particle.vz = (ringZ / reach) * speed;
  particle.vy = between(random, ...spec.rise) * lerp(DOWNWASH.speedFloor, 1, emitter.strength);
  particle.age = 0;
  particle.life = between(random, ...spec.life);
  particle.strength = emitter.strength;
  particle.size = between(random, ...DOWNWASH.sizeJitter);
  particle.floor = emitter.surfaceY;
  particle.seed = random();
}

export function stepParticle(
  particle: Particle,
  spec: KindSpec,
  deltaSeconds: number,
  frameSpeed: number,
): void {
  const damping = Math.exp(-spec.drag * deltaSeconds);
  particle.vx *= damping;
  particle.vz *= damping;
  const share = particle.age / particle.life;
  particle.vy = particle.vy * damping + (spec.curl * share * share - spec.gravity) * deltaSeconds;
  particle.x += (particle.vx + spec.wind - frameSpeed) * deltaSeconds;
  particle.y += particle.vy * deltaSeconds;
  particle.z += particle.vz * deltaSeconds;
  particle.age += deltaSeconds;
  if (particle.y >= particle.floor) return;
  if (spec.bounce < 0) {
    particle.age = particle.life;
    return;
  }
  particle.y = particle.floor;
  particle.vy = -particle.vy * spec.bounce;
  particle.vx *= DOWNWASH.floorGrip;
  particle.vz *= DOWNWASH.floorGrip;
}
