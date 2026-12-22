import { describe, expect, it } from 'vitest';
import { seededRandom } from '@core/random';
import { KIND_SPECS } from './constants';
import type { ParticleKind } from './constants';
import { deadParticle, emitParticle, isAlive, stepParticle } from './particles';
import type { Emitter } from './particles';

const FRAME = 1 / 60;
const FRAMES = 30;
const CRUISE_SPEED = 8;
const WATER = -0.6;

function emitter(overrides: Partial<Emitter> = {}): Emitter {
  return {
    centreX: 0,
    centreZ: 0,
    radiusX: 1.3,
    radiusZ: 1,
    surfaceY: 0,
    strength: 1,
    lean: 0,
    backBias: 0,
    ...overrides,
  };
}

function reachOf(kind: ParticleKind, frameSpeed: number, source: Emitter, seed: number) {
  const random = seededRandom(seed);
  const particle = deadParticle();
  emitParticle(particle, KIND_SPECS[kind], source, random);
  const reaches = [Math.hypot(particle.x, particle.z)];
  for (let frame = 0; frame < FRAMES && isAlive(particle); frame++) {
    stepParticle(particle, KIND_SPECS[kind], FRAME, frameSpeed);
    reaches.push(Math.hypot(particle.x, particle.z));
  }
  return { particle, reaches };
}

describe('downwash particles', () => {
  it.each(['dust', 'spray', 'foam', 'grit', 'mist'] as const)(
    'moves %s away from the wake spot frame after frame',
    (kind) => {
      for (let seed = 1; seed <= 40; seed++) {
        const { reaches } = reachOf(
          kind,
          0,
          emitter({ surfaceY: kind === 'spray' || kind === 'foam' ? WATER : 0 }),
          seed,
        );
        reaches.slice(1).forEach((reach, index) => expect(reach).toBeGreaterThan(reaches[index]));
      }
    },
  );

  it('starts every particle on the ring around the spot', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { reaches } = reachOf('dust', 0, emitter(), seed);
      expect(reaches[0]).toBeGreaterThan(0.8);
      expect(reaches[0]).toBeLessThan(1.5);
    }
  });

  it('trails the spray behind the board in the cruise', () => {
    const source = emitter({ surfaceY: WATER, lean: -2.2, backBias: 0.75 });
    for (let seed = 1; seed <= 40; seed++) {
      const random = seededRandom(seed);
      const particle = deadParticle();
      emitParticle(particle, KIND_SPECS.spray, source, random);
      const startX = particle.x;
      for (let frame = 0; frame < FRAMES / 2; frame++) {
        stepParticle(particle, KIND_SPECS.spray, FRAME, CRUISE_SPEED);
      }
      expect(particle.x).toBeLessThan(startX);
    }
  });

  it('drops spray back into the water and keeps grit on the pad', () => {
    const spray = reachOf('spray', 0, emitter({ surfaceY: WATER }), 7).particle;
    for (let frame = 0; frame < 200 && isAlive(spray); frame++) {
      stepParticle(spray, KIND_SPECS.spray, FRAME, 0);
    }
    expect(isAlive(spray)).toBe(false);
    const grit = reachOf('grit', 0, emitter(), 7).particle;
    for (let frame = 0; frame < 50; frame++) stepParticle(grit, KIND_SPECS.grit, FRAME, 0);
    expect(grit.y).toBeGreaterThanOrEqual(0);
  });
});
