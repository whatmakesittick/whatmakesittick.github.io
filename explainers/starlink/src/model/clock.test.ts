import { describe, expect, it } from 'vitest';
import { PHASE_IDS, RACE_IDS, ROUTE_IDS, STAGE_IDS } from '../ids';
import type { RunId } from '../ids';
import {
  CYCLE,
  PHASES,
  SLOWDOWN,
  STAGES,
  phaseAfter,
  phaseAt,
  phaseToMs,
  rateOf,
  readMessage,
  runOf,
  stageAt,
} from './clock';
import type { ClockContext } from './clock';
import { readPath } from './path';
import { raceTimes } from './race';
import { SKY_RANGE } from './schedule';

const STEP = 0.1;
const STEPS = CYCLE / STEP;
const FRAME_S = 1 / 60;
const LIFE_SECONDS = 42;

const OCEAN: ClockContext = { run: 'message', path: readPath('ocean', 0), race: null };
const NEAR: ClockContext = { run: 'message', path: readPath('near', 0), race: null };
const LIFE: ClockContext = { ...OCEAN, run: 'life' };
const RACES: readonly ClockContext[] = RACE_IDS.map((id) => ({
  ...OCEAN,
  run: 'race',
  race: raceTimes(id),
}));

const LOOPS = [
  { name: 'the ocean', context: OCEAN, seconds: 20 },
  { name: 'near ireland', context: NEAR, seconds: 14.4 },
  { name: 'the short race', context: RACES[0], seconds: 8.3 / 2.5 },
  { name: 'the long race', context: RACES[2], seconds: 30.3 / 2.5 },
  { name: 'a life', context: LIFE, seconds: LIFE_SECONDS },
];

function loopSeconds(context: ClockContext): number {
  const { run, path, race } = context;
  if (run === 'life') return LIFE_SECONDS;
  return (race?.totalMs ?? path.totalMs) * (SLOWDOWN / 1000);
}

function offTheStart(phase: number): number {
  return Math.min(phase, CYCLE - phase);
}

function visited(context: ClockContext, idAt: (phase: number) => string): string[] {
  const seen: string[] = [];
  let phase = 0;
  for (let second = 0; second < loopSeconds(context) - FRAME_S; second += FRAME_S) {
    const id = idAt(phase);
    if (seen.at(-1) !== id) seen.push(id);
    phase = phaseAfter(context, phase, FRAME_S);
  }
  return seen;
}

describe('clock', () => {
  it('covers the loop with six phases that touch, and with five stages on their borders', () => {
    const borders = PHASE_IDS.flatMap((id) => [PHASES[id].start, PHASES[id].end]);
    expect(borders[0]).toBe(0);
    expect(borders.at(-1)).toBe(CYCLE);
    PHASE_IDS.slice(1).forEach((id, index) =>
      expect(PHASES[id].start).toBe(PHASES[PHASE_IDS[index]].end),
    );
    STAGE_IDS.forEach((id, index) => {
      const { start, end, still } = STAGES[id];
      expect(start).toBe(index === 0 ? 0 : STAGES[STAGE_IDS[index - 1]].end);
      expect(borders).toContain(end);
      expect(stageAt(still)).toBe(id);
    });
    expect(STAGES.fall.end).toBe(CYCLE);
  });

  it('finds the phase and the stage at a place on the scrubber', () => {
    PHASE_IDS.forEach((id) => expect(phaseAt(PHASES[id].start)).toBe(id));
    STAGE_IDS.forEach((id) => expect(stageAt(STAGES[id].start)).toBe(id));
    expect(phaseAt(CYCLE)).toBe('back');
    expect(stageAt(CYCLE)).toBe('fall');
  });

  it('lets a race win over a life and a life over the message', () => {
    const run = (race: 'long' | null, preset: 'life' | 'net', trip: boolean): RunId =>
      runOf({ race, preset, trip });
    expect(run('long', 'life', false)).toBe('race');
    expect(run(null, 'life', false)).toBe('life');
    expect(run(null, 'life', true)).toBe('message');
    expect(run(null, 'net', false)).toBe('message');
  });

  it('maps the scrubber to rising milliseconds without a jump, under every sky', () => {
    ROUTE_IDS.forEach((route) => {
      for (let sky = SKY_RANGE.min; sky <= SKY_RANGE.max; sky += SKY_RANGE.step) {
        const path = readPath(route, sky);
        expect(phaseToMs(path, 0)).toBe(0);
        expect(phaseToMs(path, CYCLE)).toBeCloseTo(path.totalMs);
        const gaps = PHASE_IDS.slice(1).map((id) => {
          const { start } = PHASES[id];
          return phaseToMs(path, start) - phaseToMs(path, start - 1e-9);
        });
        gaps.forEach((gap) => expect(gap).toBeCloseTo(0));
        for (let step = 1; step <= STEPS; step += 1) {
          expect(phaseToMs(path, step * STEP)).toBeGreaterThan(phaseToMs(path, (step - 1) * STEP));
        }
      }
    });
  });

  it.each(LOOPS)('plays $name in $seconds seconds', ({ context, seconds }) => {
    expect(loopSeconds(context)).toBeCloseTo(seconds, 1);
    [0, 7, 17, 25.5, 40, 80].forEach((phase) => {
      const after = phaseAfter(context, phase, loopSeconds(context));
      expect(after).toBeCloseTo(phase);
    });
  });

  it('plays 400 times slower than life', () => {
    expect(SLOWDOWN).toBe(400);
  });

  it('never skips a phase, not even the short one near ireland', () => {
    [OCEAN, NEAR].forEach((context) => expect(visited(context, phaseAt)).toEqual([...PHASE_IDS]));
    expect(visited(LIFE, stageAt)).toEqual([...STAGE_IDS]);
  });

  it('adds up small steps to one long step', () => {
    let phase = 12;
    for (let step = 0; step < 100; step += 1) phase = phaseAfter(NEAR, phase, 0.05);
    expect(phase).toBeCloseTo(phaseAfter(NEAR, 12, 5));
  });

  it('stays inside the loop at its end', () => {
    [OCEAN, NEAR, LIFE, ...RACES].forEach((context) => {
      const after = phaseAfter(context, CYCLE - 1e-12, 1e-14);
      expect(after).toBeLessThan(CYCLE);
      expect(offTheStart(after)).toBeCloseTo(0);
    });
  });

  it('gives the rate of the phase it is in', () => {
    [OCEAN, NEAR, LIFE, ...RACES].forEach((context) =>
      [3, 17, 25, 37, 50, 80].forEach((phase) => {
        const seconds = 1e-3;
        const moved = phaseAfter(context, phase, 2 * seconds) - phase;
        expect(rateOf(context, 2, phase)).toBeCloseTo(moved / seconds, 4);
      }),
    );
    expect(rateOf(LIFE, 1, 0)).toBeCloseTo(15 / 7);
    expect(rateOf(OCEAN, 1, 0)).toBeCloseTo(5);
  });

  it('follows the message along its legs', () => {
    const { path } = OCEAN;
    expect(readMessage(path, 0)).toMatchObject({ ms: 0, km: 0, leg: 0, share: 0, where: 'dish' });
    expect(readMessage(path, PHASES.up.start)).toMatchObject({ leg: 1, share: 0, where: 'up' });
    const half = readMessage(path, 17);
    expect(half.share).toBeCloseTo(0.5);
    expect(half.km).toBeCloseTo(path.upKm / 2);
    expect(readMessage(path, 26)).toMatchObject({ kind: 'laser', from: 'first', to: 'relay' });
    expect(readMessage(path, 53)).toMatchObject({ where: 'server', answer: false });
    expect(readMessage(path, 80)).toMatchObject({ answer: true });
    const home = readMessage(path, CYCLE);
    expect(home).toMatchObject({ leg: path.legs.length - 1, share: 1, where: 'dish' });
    expect(home.km).toBeCloseTo(path.totalKm);
  });

  it('never walks backwards', () => {
    ROUTE_IDS.forEach((route) => {
      const path = readPath(route, 0);
      let kmBefore = 0;
      for (let step = 0; step <= STEPS; step += 1) {
        const { km, share } = readMessage(path, step * STEP);
        expect(km).toBeGreaterThanOrEqual(kmBefore - 1e-9);
        expect(share).toBeGreaterThanOrEqual(0);
        expect(share).toBeLessThanOrEqual(1);
        kmBefore = km;
      }
    });
  });
});
