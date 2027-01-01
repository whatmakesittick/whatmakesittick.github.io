import { describe, expect, it } from 'vitest';
import { PHASE_IDS } from '../ids';
import {
  CYCLE,
  MOMENT_UNITS,
  NODES,
  PHASES,
  SNAP_CLOCK_S,
  eventAt,
  phaseAt,
  secondsAt,
} from './clock';
import { unitAt } from './clock.testkit';

function clockAt(unit: number): string {
  return new Date((SNAP_CLOCK_S + secondsAt(unit)) * 1000).toISOString().slice(11, 19);
}

describe('the clock of the night', () => {
  it.each([
    [0, '22:40:00'],
    [22, '22:50:03'],
    [38, '22:51:39'],
    [50, '22:53:48'],
    [66, '22:57:48'],
    [82, '23:08:00'],
    [100, '23:40:00'],
  ])('shows unit %s as %s in Churchill', (unit, clock) => {
    expect(clockAt(unit)).toBe(clock);
  });

  it('goes both ways', () => {
    for (let unit = 0; unit <= CYCLE; unit += 0.7) {
      expect(unitAt(secondsAt(unit))).toBeCloseTo(unit, 9);
    }
    expect(NODES[0][0]).toBe(0);
  });

  it('puts the measured events where the scrubber shows them', () => {
    const units = [25, 35, 144, 180, 182, 267, 694].map((seconds) => unitAt(seconds));
    [26.2, 27.8, 42.5, 45.8, 46, 52.8, 72].forEach((unit, index) =>
      expect(units[index]).toBeCloseTo(unit, 1),
    );
  });

  it('has five phases without a gap', () => {
    expect(PHASES.map(({ id }) => id)).toEqual([...PHASE_IDS]);
    PHASES.slice(1).forEach(({ start }, index) => expect(start).toBe(PHASES[index].end));
    expect(PHASES[PHASES.length - 1].end).toBe(CYCLE);
    expect([0, 21.9, 22, 38, 50, 82, 100].map(phaseAt)).toEqual([
      'quiet',
      'quiet',
      'snap',
      'firstLight',
      'breakup',
      'fading',
      'fading',
    ]);
  });

  it('names what happens at every moment', () => {
    expect([-1, 0, 25, 96, 144, 182, 225, 1077].map((s) => eventAt(s, true))).toEqual([
      'stretch',
      'snap',
      'felt',
      'firstLight',
      'flow',
      'nearSnap',
      'breakup',
      'fading',
    ]);
    expect(eventAt(secondsAt(MOMENT_UNITS.firstLight), true)).toBe('firstLight');
    expect(eventAt(secondsAt(MOMENT_UNITS.breakup), true)).toBe('breakup');
    expect(eventAt(300, false)).toBe('calm');
  });
});
