import { describe, expect, it } from 'vitest';
import { EVENT_IDS, PLACE_IDS, PRESET_IDS } from '../ids';
import type { Run } from '../ids';
import {
  CYCLE,
  EARLY_UNIT,
  MIDDLE_UNIT,
  MOMENT_UNITS,
  REST_UNITS,
  START_UNITS,
  TARIFA_RUN,
  TRACK_UNITS,
  WORLD_RUN,
  carriedUnit,
  countdownSeconds,
  countdownStep,
  countdownUnit,
  nodesOf,
  phaseAt,
  phasesOf,
  runOf,
  secondsAt,
  secondsToDark,
  unitAt,
} from './clock';
import { circumstancesOf } from './local';
import { MOON_RANGE } from './scale';
import { spotAt } from './shadow';

const LOCAL_RUNS: Run[] = (['aug2', 'last', 'feb6'] as const).flatMap((event) =>
  PLACE_IDS.map((place): Run => ({ kind: 'local', event, place, moonKm: null })),
);
const WHAT_IF_RUNS: Run[] = Array.from({ length: 51 }, (_, step) => ({
  kind: 'local',
  event: 'aug2',
  place: 'luxor',
  moonKm: MOON_RANGE.min + step * MOON_RANGE.step,
}));
const RUNS: Run[] = [
  ...EVENT_IDS.map((event): Run => ({ ...WORLD_RUN, event })),
  ...LOCAL_RUNS,
  ...WHAT_IF_RUNS,
];

const seconds = (id: 'c2' | 'c3') => circumstancesOf('aug2', 'tarifa')[id] ?? 0;

describe('runs', () => {
  it('always rise in units and in time, from 0 to 100', () => {
    RUNS.forEach((run) => {
      const nodes = nodesOf(run);
      expect(nodes[0][0]).toBe(0);
      expect(nodes[nodes.length - 1][0]).toBe(CYCLE);
      nodes.slice(1).forEach(([unit, ut], index) => {
        expect(unit).toBeGreaterThan(nodes[index][0]);
        expect(ut).toBeGreaterThan(nodes[index][1]);
      });
    });
  });

  it('go from units to time and back', () => {
    RUNS.forEach((run) =>
      [0, 13, 41, 50, 58.5, 100].forEach((unit) =>
        expect(unitAt(secondsAt(unit, run), run)).toBeCloseTo(unit, 6),
      ),
    );
  });

  it('follow the sight', () => {
    const inputs = { event: 'feb6', place: 'atlantic', moonKm: null } as const;
    expect(runOf({ ...inputs, sight: 'ground' })).toEqual(TARIFA_RUN);
    expect(runOf({ ...inputs, sight: 'space' }).kind).toBe('world');
    expect(runOf({ ...inputs, sight: 'sun' })).toEqual({ kind: 'local', ...inputs });
  });

  it('put the spot on the Strait at unit 26 and on León at unit 78', () => {
    expect(spotAt('aug2', secondsAt(26, WORLD_RUN))?.longitude).toBeCloseTo(-5.5, 1);
    const leon = secondsAt(78, { ...WORLD_RUN, event: 'last' });
    expect(Math.abs(leon - circumstancesOf('last', 'leon').max)).toBeLessThan(1);
  });

  it('start the tracks when the middle of the spot has landed', () => {
    expect(spotAt('aug2', secondsAt(TRACK_UNITS.aug2.start, WORLD_RUN))).not.toBeNull();
    const last = { ...WORLD_RUN, event: 'last' } as const;
    expect(spotAt('last', secondsAt(TRACK_UNITS.last.start, last))).not.toBeNull();
  });
});

describe('phases', () => {
  it('fill every run without gaps', () => {
    RUNS.forEach((run) => {
      const phases = phasesOf(run);
      expect(phases[0].start).toBe(0);
      expect(phases[phases.length - 1].end).toBe(CYCLE);
      phases.slice(1).forEach(({ start }, index) => expect(start).toBe(phases[index].end));
    });
  });

  it('are dark exactly between the second and the third contact', () => {
    expect(phaseAt(unitAt(seconds('c2') + 0.01, TARIFA_RUN), TARIFA_RUN)).toBe('dark');
    expect(phaseAt(unitAt(seconds('c3') + 0.01, TARIFA_RUN), TARIFA_RUN)).toBe('back');
    expect(phaseAt(MIDDLE_UNIT, { ...TARIFA_RUN, event: 'feb6', place: 'atlantic' })).toBe('ring');
    expect(phaseAt(60, { ...TARIFA_RUN, place: 'kyiv' })).toBe('back');
  });
});

describe('carriedUnit', () => {
  it('keeps the moment when the sight changes', () => {
    const unit = carriedUnit(EARLY_UNIT, WORLD_RUN, TARIFA_RUN);
    expect(secondsAt(unit, TARIFA_RUN)).toBeCloseTo(secondsAt(EARLY_UNIT, WORLD_RUN), 3);
  });

  it('goes to the last minute before the dark when the moment lies outside', () => {
    expect(carriedUnit(90, WORLD_RUN, TARIFA_RUN)).toBe(EARLY_UNIT);
  });

  it('goes to the middle of another eclipse', () => {
    expect(carriedUnit(12, WORLD_RUN, { ...WORLD_RUN, event: 'may6' })).toBe(MIDDLE_UNIT);
  });
});

describe('countdown', () => {
  it('starts 27 minutes before the dark, half covered, and ends inside it', () => {
    expect(countdownSeconds(0)).toBe(1620);
    const inside = secondsAt(countdownUnit(100), TARIFA_RUN) - seconds('c2');
    expect(inside).toBeCloseTo(3, 3);
  });

  it('finds its own step again', () => {
    [0, 12, 41, 77, 95, 100].forEach((step) =>
      expect(countdownStep(secondsAt(countdownUnit(step), TARIFA_RUN))).toBe(step),
    );
  });

  it('counts the seconds that are left', () => {
    expect(secondsToDark(seconds('c2') - 60)).toBeCloseTo(60, 6);
  });
});

describe('units of the chapters', () => {
  it('lie inside the run', () => {
    PRESET_IDS.forEach((id) => {
      expect(REST_UNITS[id]).toBeLessThanOrEqual(CYCLE);
      expect(START_UNITS[id]).toBeGreaterThanOrEqual(0);
    });
  });

  it('put the beads and the diamond before the dark and the return after it', () => {
    const at = (unit: number) => secondsAt(unit, TARIFA_RUN);
    expect(at(MOMENT_UNITS.beads) - seconds('c2')).toBeCloseTo(-4, 3);
    expect(at(MOMENT_UNITS.diamond) - seconds('c2')).toBeCloseTo(-1.5, 3);
    expect(at(MOMENT_UNITS.back) - seconds('c3')).toBeCloseTo(0.5, 3);
  });
});
