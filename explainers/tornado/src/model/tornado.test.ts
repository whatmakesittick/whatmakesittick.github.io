import { describe, expect, it } from 'vitest';
import type { TornadoInputs, TornadoReading } from '../ids';
import { OPENING } from './assemblyState';
import { CYCLE, MOMENTS, minutesAt, unitOf } from './clock';
import { touchesGround } from './funnel';
import { CALM_MS, MINUTE_TABLE, flowAt } from './minutes';
import { DAY_CONE, EL_RENO, dayTornado, groundWidthM, tornadoOf } from './tornado';

const AT_THE_CONE = dayTornado(minutesAt(unitOf('cone')));

const GLIDING = {
  reach: 0.12,
  body: 0.14,
  footM: 12,
  headM: 26,
  ringM: 220,
  windMs: 7,
  rope: 0.1,
  dust: 0.12,
  rainWrap: 0.06,
} as const satisfies Partial<Record<keyof TornadoReading, number>>;

function shown(change: Partial<TornadoInputs>, unit = unitOf('cone')): TornadoReading {
  return tornadoOf({ ...OPENING, ...change }, unit);
}

describe('the tornado of the day', () => {
  it('goes through the widths and the winds of the minute table', () => {
    MINUTE_TABLE.forEach(([minute, footM, topM, ringM, windMs]) => {
      const tornado = dayTornado(minute);
      expect(groundWidthM(tornado)).toBeCloseTo(footM, 6);
      expect(tornado.headM).toBeCloseTo(topM, 6);
      expect(tornado.ringM).toBeCloseTo(ringM, 6);
      expect(tornado.windMs).toBeCloseTo(Math.max(windMs, CALM_MS), 6);
    });
  });

  it('is wind alone for 14 minutes before the funnel stands on the ground', () => {
    const units = Array.from({ length: CYCLE * 10 + 1 }, (_, index) => index / 10);
    const stands = units.filter((unit) => touchesGround(dayTornado(minutesAt(unit))));
    expect(minutesAt(stands[0]) - MOMENTS.birth).toBeGreaterThan(13.3);
    expect(minutesAt(stands[0]) - MOMENTS.birth).toBeLessThan(14.3);
    expect(minutesAt(stands[stands.length - 1])).toBeGreaterThan(59);
    stands.slice(1).forEach((unit, at) => expect(unit - stands[at]).toBeLessThan(0.11));
    expect(dayTornado(MOMENTS.windOnly).body).toBe(0);
  });

  it('hangs 200 m above the ground at 15:56 and shows a thin funnel at 16:02 that goes again', () => {
    expect(Math.abs(dayTornado(MOMENTS.hangingTip).tipM - 200)).toBeLessThan(5);
    const thin = dayTornado(MOMENTS.thinFunnel);
    expect(thin.tipM).toBeGreaterThan(0);
    expect(thin.footM).toBe(30);
    expect(dayTornado(33.9).body).toBeLessThan(0.4);
  });

  it('never jumps from one tenth of a unit to the next', () => {
    for (let unit = 0.1; unit <= CYCLE; unit += 0.1) {
      const [before, now] = [unit - 0.1, unit].map((at) => dayTornado(minutesAt(at)));
      (Object.keys(GLIDING) as (keyof typeof GLIDING)[]).forEach((key) =>
        expect(Math.abs(now[key] - before[key]), `${key} at ${unit}`).toBeLessThan(GLIDING[key]),
      );
      [now.foot, now.bend].forEach((plan, at) => {
        const last = [before.foot, before.bend][at];
        expect(Math.hypot(plan[0] - last[0], plan[1] - last[1])).toBeLessThan(13);
      });
    }
  });

  it('leans and bends most at the end, when the cold air has taken over', () => {
    const away = ({ foot }: TornadoReading) => Math.hypot(...foot);
    expect(away(dayTornado(MOMENTS.rope))).toBeGreaterThan(2 * away(DAY_CONE));
    expect(dayTornado(MOMENTS.rope).rope).toBe(1);
    expect(flowAt(MOMENTS.rope).warm).toBeLessThan(0.3);
    expect(flowAt(MOMENTS.rope).cool).toBe(1);
  });
});

describe('the tornado of a thought experiment', () => {
  it('is the day itself while the sliders stand at the values of the day', () => {
    expect(shown({ preset: 'funnel' })).toEqual(AT_THE_CONE);
    expect(shown({ preset: 'inside' })).toEqual(AT_THE_CONE);
  });

  it('does not hang under an ordinary storm', () => {
    const [ordinary, between, strong] = [10, 19, 35].map((shearMs) => shown({ shearMs }));
    expect(ordinary).toMatchObject({ reach: 0, body: 0, dust: 0, windMs: CALM_MS });
    expect(between.body).toBeLessThan(1);
    expect(strong).toEqual(shown({}));
  });

  it('draws back in dry air and grows fat in damp air', () => {
    const [dry, damp] = [16, 4].map((spreadC) => shown({ preset: 'funnel', spreadC }));
    expect(groundWidthM(dry)).toBe(0);
    expect(groundWidthM(damp)).toBeGreaterThan(2 * groundWidthM(DAY_CONE));
    expect(damp.headM).toBeGreaterThan(damp.footM);
  });

  it('breaks up when it turns hard, and is enormous at El Reno', () => {
    expect(shown({ preset: 'inside', swirl: 100 })).toMatchObject({ vortices: 4, split: 1 });
    const widest = shown({ preset: 'inside', stand: 'compare', record: 'elReno' });
    expect(widest.dustM).toBe(EL_RENO.widthM);
  });

  it('goes back to the day as soon as the clock runs', () => {
    expect(shown({ preset: 'inside', swirl: 100, held: false })).toEqual(AT_THE_CONE);
  });
});
