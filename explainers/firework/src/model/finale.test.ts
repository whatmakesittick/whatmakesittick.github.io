import { describe, expect, it } from 'vitest';
import { PACKING_IDS, PALETTE_IDS } from '../ids';
import { FINALE, FLASH_GAP_S, finaleFlash, finaleShells, withFewerShells } from './finale';
import { heightAt } from './flight';
import { longestBurn, starList } from './packing';

const STEP_S = 0.05;

describe('the finale', () => {
  it('fires every pattern and every colour pair, and the chosen pattern last in the middle', () => {
    PACKING_IDS.forEach((last) => {
      const shells = finaleShells(last);
      const packings = new Set(shells.map(({ packing }) => packing));
      const palettes = new Set(
        shells.flatMap(({ packing }) => starList(packing).map(({ palette }) => palette)),
      );
      expect(shells.length).toBeGreaterThanOrEqual(10);
      expect(shells.length).toBeLessThanOrEqual(14);
      expect([...packings].sort()).toEqual([...PACKING_IDS].sort());
      expect([...palettes].sort()).toEqual([...PALETTE_IDS].sort());
      expect(shells.at(-1)).toMatchObject({ packing: last, x: 0 });
      expect(shells.at(-1)?.turn).toBeCloseTo(0);
    });
  });

  it('gives the same show for the same pattern', () => {
    expect(finaleShells('ring')).toBe(finaleShells('ring'));
    expect(finaleShells('ring').slice(0, -1)).toEqual(finaleShells('heart').slice(0, -1));
  });

  it('starts slowly, quickens and leaves a dark sky at the end', () => {
    const times = finaleShells('ball').map(({ burstAt }) => burstAt);
    const gaps = times.slice(1).map((time, index) => time - times[index]);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(gaps[0]).toBeGreaterThan(2 * gaps[6]);
    finaleShells('ball').forEach(({ burstAt, packing }) =>
      expect(burstAt + longestBurn(packing)).toBeLessThan(FINALE.seconds - 0.5),
    );
  });

  it('flies the shell of the page to a height near its own', () => {
    finaleShells('ball').forEach(({ fuse, height }) => {
      expect(height).toBe(heightAt(fuse));
      expect(height).toBeGreaterThan(150);
    });
  });

  it('flashes for the last shell and leaves a long pause between two flashes', () => {
    const flashing = finaleShells('star').filter(({ flashes }) => flashes);
    expect(flashing.at(-1)?.packing).toBe('star');
    flashing
      .slice(1)
      .forEach(({ burstAt }, index) =>
        expect(burstAt - flashing[index].burstAt).toBeGreaterThanOrEqual(FLASH_GAP_S),
      );
    let rises = 0;
    let last = 0;
    for (let clock = 0; clock < FINALE.seconds; clock += STEP_S) {
      const flash = finaleFlash('star', clock);
      if (last === 0 && flash > 0) rises += 1;
      last = flash;
    }
    expect(rises).toBe(flashing.length);
  });

  it('keeps the flashing shells and the last volley in the small show', () => {
    const shells = finaleShells('spiral');
    const fewer = withFewerShells(shells);
    expect(fewer.length).toBeLessThan(shells.length);
    expect(fewer.at(-1)).toBe(shells.at(-1));
    expect(fewer).toEqual(expect.arrayContaining(shells.filter(({ flashes }) => flashes)));
  });
});
