import { beforeAll, describe, expect, it } from 'vitest';
import { PHASE_IDS } from './ids';
import type { MachineId } from './ids';
import { PHASE_RANGES } from './model/timeMap';
import {
  COFFEE_TIMELINE_BASE,
  createCoffeeTimeline,
  describePhase,
  formatPhase,
  formatSpeed,
} from './timeline';
import { TEST_LOCALE, initTestLocale } from './ui/testing';

describe('coffee timeline', () => {
  beforeAll(() => initTestLocale());

  it('loops over a cycle of 1000 units with the scrubber steps', () => {
    expect(COFFEE_TIMELINE_BASE).toMatchObject({
      cycle: 1000,
      loop: true,
      step: 2,
      nudge: { fine: 5, coarse: 50 },
    });
  });

  it('has the four phases from the time map', () => {
    expect(COFFEE_TIMELINE_BASE.phases.map((phase) => phase.id)).toEqual([...PHASE_IDS]);
    for (const phase of COFFEE_TIMELINE_BASE.phases) {
      const id = phase.id as keyof typeof PHASE_RANGES;
      expect(phase.start).toBe(PHASE_RANGES[id].start);
      expect(phase.end).toBe(PHASE_RANGES[id].end);
    }
  });

  it('offers speeds from 1 to 4', () => {
    expect(COFFEE_TIMELINE_BASE.speed).toMatchObject({ min: 1, max: 4 });
  });

  it('formats the speed as a factor', () => {
    const factor = (speed: number) => formatSpeed(speed);
    expect([1, 2, 3, 4].map(factor)).toEqual(['0.25×', '0.5×', '1×', '2×']);
  });

  it('runs 25 units per second at the default speed', () => {
    expect(COFFEE_TIMELINE_BASE.rate(3)).toBe(25);
  });

  it('shows the machine clock', () => {
    expect(formatPhase(0, 'moka')).toBe('0:00');
    expect(formatPhase(1000, 'moka')).toBe('0:00');
    expect(formatPhase(999, 'moka')).toMatch(/^5:\d\d$/);
    expect(formatPhase(500, 'drip')).not.toBe(formatPhase(500, 'espresso'));
  });

  it('describes the machine, the clock and the phase note', () => {
    const machine: MachineId = 'drip';
    const text = describePhase(500, machine);
    expect(text).toContain(TEST_LOCALE.machines[machine]);
    expect(text).toContain(formatPhase(500, machine));
    expect(text).toContain(TEST_LOCALE.phaseNotes[machine].brew);
  });

  it('follows the machine getter', () => {
    let machine: MachineId = 'moka';
    const timeline = createCoffeeTimeline(() => machine);
    expect(timeline.formatInputs?.()).toEqual(['moka']);
    const mokaText = timeline.formatPhase(300);
    machine = 'espresso';
    expect(timeline.formatInputs?.()).toEqual(['espresso']);
    expect(timeline.formatPhase(300)).not.toBe(mokaText);
    expect(timeline.describePhase(300)).toContain(TEST_LOCALE.machines.espresso);
  });
});
