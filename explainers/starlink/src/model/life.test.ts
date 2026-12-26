import { describe, expect, it } from 'vitest';
import { lerp } from '@core/math';
import { STAGE_IDS } from '../ids';
import type { LifeReading, StageId } from '../ids';
import { CYCLE, STAGES } from './clock';
import { RELEASE_HEIGHT_KM, readLife } from './life';
import { ORBIT_HEIGHT_KM } from './scale';

function at(stage: StageId, share: number): LifeReading {
  return readLife(lerp(STAGES[stage].start, STAGES[stage].end, share));
}

const SHARES = Array.from({ length: 101 }, (_, step) => step / 100);

describe('life', () => {
  it('releases the stack at 300 km and lets the rods go first', () => {
    expect(at('launch', 0.3)).toMatchObject({ heightKm: RELEASE_HEIGHT_KM, spread: 0, unfold: 0 });
    expect(at('launch', 0.99).spread).toBeCloseTo(1, 2);
    expect(at('launch', 0.99).x).toBe(0);
  });

  it('climbs from 300 to 480 km with the wings open and the engine on', () => {
    expect(at('climb', 0).heightKm).toBeCloseTo(RELEASE_HEIGHT_KM);
    expect(at('climb', 0).x).toBeCloseTo(-1.8);
    expect(at('climb', 0).unfold).toBe(0);
    expect(at('climb', 0.5)).toMatchObject({ unfold: 1, thrust: 1 });
    expect(at('climb', 0.5).heightKm).toBeCloseTo(390);
    expect(at('climb', 0.9999).heightKm).toBeCloseTo(ORBIT_HEIGHT_KM);
    expect(at('climb', 0.9999).x).toBeCloseTo(0);
  });

  it('pushes three times against the thin air while it works', () => {
    [0.2, 0.5, 0.8].forEach((share) => expect(at('work', share).thrust).toBeCloseTo(1));
    [0, 0.35, 0.65, 0.99].forEach((share) => expect(at('work', share).thrust).toBe(0));
    expect(at('work', 0.5)).toMatchObject({ air: 1, heightKm: ORBIT_HEIGHT_KM, unfold: 1 });
  });

  it('is aside before the scrap has come half way', () => {
    expect(at('dodge', 0.18).thrust).toBeCloseTo(1);
    expect(at('dodge', 0.2).debris).toBe(0);
    expect(at('dodge', 0.5).debris).toBeCloseTo(0.5);
    expect(at('dodge', 0.45).aside).toBeCloseTo(0.25);
    expect(at('dodge', 0.9).debris).toBe(1);
    expect(at('dodge', 0.9999).aside).toBeCloseTo(0);
  });

  it('falls to 80 km and burns up on the way', () => {
    expect(at('fall', 0).heightKm).toBeCloseTo(ORBIT_HEIGHT_KM);
    expect(at('fall', 0.96).heightKm).toBeCloseTo(80);
    expect(at('fall', 0.96)).toMatchObject({ heat: 1 });
    expect(at('fall', 0.97).burnt).toBe(1);
    expect(at('fall', 0.96).x).toBeCloseTo(2.3);
    expect(at('fall', 0.5).heat).toBe(0);
    [0.1, 0.25, 0.4].forEach((share) => expect(at('fall', share).thrust).toBeCloseTo(1));
    expect(at('fall', 0.5).thrust).toBe(0);
  });

  it('only ever falls in the last stage', () => {
    const heights = SHARES.map((share) => at('fall', Math.min(share, 0.9999)).heightKm);
    heights
      .slice(1)
      .forEach((height, index) => expect(height).toBeLessThanOrEqual(heights[index] + 1e-9));
  });

  it('shows what each stage is about at its still', () => {
    const stills = Object.fromEntries(
      STAGE_IDS.map((stage) => [stage, readLife(STAGES[stage].still)]),
    ) as Record<StageId, LifeReading>;
    expect(stills.launch.spread).toBeGreaterThan(0.5);
    expect(stills.climb.thrust).toBeGreaterThan(0.9);
    expect(stills.work.thrust).toBeGreaterThan(0.9);
    expect(stills.dodge.aside).toBeCloseTo(0.25);
    expect(stills.fall.heat).toBeGreaterThan(0.5);
    expect(stills.fall.burnt).toBe(0);
  });

  it('keeps every value in its range', () => {
    for (let phase = 0; phase <= CYCLE; phase += 0.1) {
      const life = readLife(phase);
      const { share, spread, unfold, thrust, air, debris, heat, burnt } = life;
      [share, spread, unfold, thrust, air, debris, heat, burnt].forEach((value) => {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1);
      });
      expect(life.heightKm).toBeGreaterThan(79.9);
      expect(life.heightKm).toBeLessThanOrEqual(ORBIT_HEIGHT_KM);
    }
  });
});
