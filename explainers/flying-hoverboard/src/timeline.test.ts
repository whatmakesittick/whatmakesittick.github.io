import { beforeAll, describe, expect, it } from 'vitest';
import { PHASE_IDS } from './ids';
import { HOVERBOARD_TIMELINE, describePhase, formatPhase, formatSpeed } from './timeline';
import { initTestLocale } from './ui/testing';

describe('timeline', () => {
  beforeAll(() => initTestLocale());

  it('runs the 68 s flight once at real time', () => {
    expect(HOVERBOARD_TIMELINE).toMatchObject({ cycle: 68, loop: false, step: 0.1 });
    expect(HOVERBOARD_TIMELINE.rate(1)).toBe(1);
    expect(HOVERBOARD_TIMELINE.rate(0.25)).toBe(0.25);
    expect(HOVERBOARD_TIMELINE.phases.map((phase) => phase.id)).toEqual([...PHASE_IDS]);
  });

  it('tiles the flight with its phases', () => {
    const { phases, cycle } = HOVERBOARD_TIMELINE;
    expect(phases[0].start).toBe(0);
    expect(phases.at(-1)?.end).toBe(cycle);
    phases.slice(1).forEach((phase, index) => expect(phase.start).toBe(phases[index].end));
  });

  it('formats the time with one decimal and names the phase', () => {
    expect(formatPhase(37)).toContain('37.0');
    expect(describePhase(12.34)).toContain('12.3');
    expect(formatSpeed(0.25)).toContain('0.25');
  });
});
