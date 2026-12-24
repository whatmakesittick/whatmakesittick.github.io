import { describe, expect, it } from 'vitest';
import { PACKING_IDS } from '../ids';
import type { ShowChoices } from '../ids';
import { FUSE } from './flight';
import { starList } from './packing';
import { BURST_FROM, CYCLE_UNITS, LAUNCH_FROM, MOMENTS } from './phases';
import { burstRadius, readShow } from './reading';
import { starPosition } from './starMotion';

const STEP = 0.05;
const BALL: ShowChoices = { packing: 'ball', fuse: FUSE.default, air: 'on' };

function run(choices: ShowChoices, from = 0) {
  const count = Math.round((CYCLE_UNITS - from) / STEP);
  return Array.from({ length: count + 1 }, (_, index) => readShow(from + index * STEP, choices));
}

describe('reading of the show', () => {
  it('stands still before the launch', () => {
    const { clock, burstAge, shell, burst } = readShow(3, BALL);
    expect(clock).toBeNull();
    expect(burstAge).toBeNull();
    expect(shell).toMatchObject({ height: 0, speed: 0, travel: 0, fuseShare: 0, whole: true });
    expect(burst).toMatchObject({ width: 0, starSpeed: 0, glow: 0, flash: 0 });
  });

  it('measures the burst out to its farthest star, also where it is taller than wide', () => {
    const farther = PACKING_IDS.map((packing) => {
      const { burst, burstAge } = readShow(MOMENTS.ballOpen, { ...BALL, packing });
      const { shellSpeed, width } = burst;
      const radius = burstRadius(packing, burstAge ?? 0, { shellSpeed, air: 'on' });
      expect(radius, packing).toBeGreaterThan((width / 2) * 0.99);
      return [packing, radius / (width / 2)] as const;
    });
    const share = Object.fromEntries(farther);
    expect(share.ball).toBeCloseTo(1, 1);
    expect(share.spiral).toBeGreaterThan(1.1);
  });

  it('changes the clock with every step of the scrubber', () => {
    const clocks = run(BALL, LAUNCH_FROM).map(({ clock }) => clock ?? 0);
    clocks.slice(1).forEach((clock, index) => expect(clock).toBeGreaterThan(clocks[index]));
  });

  it('burns the fuse through at the burst, for every delay', () => {
    [FUSE.min, FUSE.default, FUSE.max].forEach((fuse) => {
      const choices = { ...BALL, fuse };
      expect(readShow(BURST_FROM, choices).shell.fuseShare).toBeCloseTo(1, 6);
      const shares = run(choices).map(({ shell }) => shell.fuseShare);
      shares.slice(1).forEach((share, index) => {
        expect(share).toBeGreaterThanOrEqual(shares[index]);
      });
    });
  });

  it('opens about 150 m wide at the height the shell reached', () => {
    const last = readShow(CYCLE_UNITS, BALL);
    expect(last.burst.width).toBeGreaterThan(145);
    expect(last.burst.width).toBeLessThan(160);
    expect(last.shell.height).toBeCloseTo(190, 0);
    expect(last.burst.height).toBeLessThan(last.shell.height);
    expect(last.shell.whole).toBe(false);
  });

  it('opens about three times as wide without air', () => {
    const wide = readShow(CYCLE_UNITS, { ...BALL, air: 'off' }).burst;
    const ratio = wide.width / readShow(CYCLE_UNITS, BALL).burst.width;
    expect(ratio).toBeGreaterThan(2.8);
    expect(ratio).toBeLessThan(3.4);
    expect(wide.starSpeed).toBeGreaterThan(readShow(CYCLE_UNITS, BALL).burst.starSpeed);
  });

  it.each([FUSE.min, FUSE.default, FUSE.max])(
    'keeps the gauge on the drawn stars with a fuse of %s seconds',
    (fuse) => {
      const { burst, burstAge } = readShow(BURST_FROM, { ...BALL, fuse });
      const age = burstAge ?? 0;
      const step = 1e-4;
      const conditions = { shellSpeed: burst.shellSpeed, air: 'on' } as const;
      const speeds = starList('ball').map((star) => {
        const [x, y, z] = starPosition(star, age, conditions);
        const [nextX, nextY, nextZ] = starPosition(star, age + step, conditions);
        return Math.hypot(nextX - x, nextY - y, nextZ - z) / step;
      });
      expect(burst.starSpeed / Math.max(...speeds)).toBeCloseTo(1, 1);

      const later = readShow(MOMENTS.ballOpen, { ...BALL, fuse });
      const heights = starList('ball').map(
        (star) => starPosition(star, later.burstAge ?? 0, conditions)[1],
      );
      const middle = (Math.max(...heights) + Math.min(...heights)) / 2;
      expect(Math.abs(later.burst.height - later.shell.height - middle)).toBeLessThan(4);
      expect(burst.together).toBe(fuse === FUSE.default);
    },
  );

  it('calls the stars equally fast only in a plain ball', () => {
    const together = PACKING_IDS.filter(
      (packing) => readShow(MOMENTS.ballOpen, { ...BALL, packing }).burst.together,
    );
    expect(together).toEqual(['ball']);
  });

  it('is halfway through its colours at the moment of the change', () => {
    const { changed } = readShow(MOMENTS.colourChange, BALL).burst;
    expect(changed).toBeGreaterThan(0.3);
    expect(changed).toBeLessThan(0.7);
  });

  it('lights the sky once per burst and never more than full', () => {
    PACKING_IDS.forEach((packing) => {
      const glows = run({ ...BALL, packing }).map(({ burst }) => burst.glow);
      const peak = glows.indexOf(Math.max(...glows));
      expect(Math.max(...glows)).toBeLessThanOrEqual(1);
      glows.slice(1).forEach((glow, index) => {
        const rose = glow - glows[index];
        if (index + 1 <= peak) expect(rose).toBeGreaterThanOrEqual(0);
        else expect(rose).toBeLessThanOrEqual(0);
      });
    });
  });

  it('ends with some stars still burning', () => {
    PACKING_IDS.forEach((packing) => {
      const age = readShow(CYCLE_UNITS, { ...BALL, packing }).burstAge ?? 0;
      const largest = Math.max(...starList(packing).map(({ size }) => size));
      const longest = starList(packing).filter(({ size }) => size === largest);
      const lit = longest.filter(({ burn }) => burn > age);
      expect(lit.length / longest.length).toBeGreaterThan(0.2);
    });
  });
});
