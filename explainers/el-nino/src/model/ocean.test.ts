import { describe, expect, it } from 'vitest';
import type { OceanChoices, OceanReading } from '../ids';
import { CYCLE_MONTHS, MOMENTS } from './calendar';
import { createOcean, fittedEastDepth, readOcean, runOf } from './ocean';
import { NORMAL_DEPTH_M, NORMAL_SURFACE_C, boxMean, meanOf } from './profiles';
import { EVENT_ANOMALY_C, EVENT_HEAT_C, NORMAL_BOX_C } from './records';
import { SAMPLE_COUNT, SAMPLE_LONS, sampleAt } from './scale';
import { ONE_WAVE_SPAN } from './waves';
import { TRADE_RANGE, tiltForWind } from './wind';

const EVENT: OceanChoices = { year: 'el-nino', waves: 'series', wind: null };
const NORMAL: OceanChoices = { ...EVENT, year: 'normal' };
const LA_NINA: OceanChoices = { ...EVENT, year: 'la-nina' };
const ONE_WAVE: OceanChoices = { ...EVENT, waves: 'one' };

const LAST = SAMPLE_COUNT - 1;
const JANUARY_1998 = 12.5;
const COOLED_E = 235;
const STEPS_PER_MONTH = 20;

function monthly(read: (ocean: OceanReading) => number, choices = EVENT): number[] {
  return EVENT_ANOMALY_C.map((_, month) => {
    const values = Array.from({ length: STEPS_PER_MONTH }, (_step, step) =>
      read(readOcean(month + (step + 0.5) / STEPS_PER_MONTH, choices)),
    );
    return meanOf(values);
  });
}

function fromMonth(from: number, to: number, step = 0.1): number[] {
  return Array.from(
    { length: Math.round((to - from) / step) + 1 },
    (_, index) => from + index * step,
  );
}

describe('the run', () => {
  it('follows the year, the waves and the wind experiment', () => {
    expect(runOf(EVENT)).toBe('event');
    expect(runOf(ONE_WAVE)).toBe('oneWave');
    expect(runOf({ ...NORMAL, waves: 'one' })).toBe('normal');
    expect(runOf(LA_NINA)).toBe('laNina');
    expect(runOf({ ...LA_NINA, wind: 0 })).toBe('wind');
  });

  it('writes into the reading it is given', () => {
    const target = createOcean();
    const { depthM } = target;
    expect(readOcean(3, EVENT, target)).toBe(target);
    expect(target.depthM).toBe(depthM);
    expect(target).toEqual(readOcean(3, EVENT));
  });

  it('stays finite from the first month to the last', () => {
    [EVENT, ONE_WAVE, NORMAL, LA_NINA].forEach((choices) =>
      fromMonth(0, CYCLE_MONTHS, 0.5).forEach((month) => {
        const { depthM, surfaceC, levelCm, windMs } = readOcean(month, choices);
        [depthM, surfaceC, levelCm, windMs].forEach((values) =>
          values.forEach((value) => expect(Number.isFinite(value)).toBe(true)),
        );
      }),
    );
  });
});

describe('the event of 1997', () => {
  it('shows the measured surface in the box it draws', () => {
    EVENT_ANOMALY_C.forEach((anomaly, month) => {
      const ocean = readOcean(month + 0.5, EVENT);
      const drawn = boxMean(ocean.surfaceC) - NORMAL_BOX_C[month % 12];
      expect(Math.abs(drawn - anomaly)).toBeLessThan(0.1);
      expect(Math.abs(ocean.anomalyC - anomaly)).toBeLessThan(0.1);
    });
  });

  it('keeps the monthly depth in the east close to the fit', () => {
    monthly(({ eastDepthM }) => eastDepthM).forEach((depth, month) => {
      expect(Math.abs(depth - fittedEastDepth(EVENT_HEAT_C[month]))).toBeLessThan(12);
    });
  });

  it('smooths single waves out of the monthly mean depth', () => {
    const daily = Array.from({ length: 721 }, (_, day) => readOcean(day / 30, EVENT).eastMeanM);
    const jumps = daily.slice(1).map((depth, day) => Math.abs(depth - daily[day]));
    expect(Math.max(...jumps)).toBeLessThan(2);
    monthly(({ eastMeanM }) => eastMeanM).forEach((depth, month) => {
      expect(Math.abs(depth - fittedEastDepth(EVENT_HEAT_C[month]))).toBeLessThan(6);
    });
  });

  it('reaches 120 to 150 m in the east, over 90 m deeper than normal somewhere', () => {
    const oceans = fromMonth(8, 11).map((month) => readOcean(month, EVENT));
    const deepest = Math.max(...oceans.map(({ eastDepthM }) => eastDepthM));
    expect(deepest).toBeGreaterThan(120);
    expect(deepest).toBeLessThan(150);
    expect(Math.max(...oceans.map(({ deepeningM }) => deepeningM))).toBeGreaterThan(90);
  });

  it('thins the warm layer months before the surface cools', () => {
    const peak = readOcean(MOMENTS.peak, EVENT);
    const january = readOcean(JANUARY_1998, EVENT);
    expect(peak.eastDepthM - january.eastDepthM).toBeGreaterThan(50);
    expect(january.eastDepthM).toBeLessThan(70);
    expect(Math.abs(january.anomalyC - peak.anomalyC)).toBeLessThan(0.1);
  });

  it('nearly loses the contrast between west and east at the peak', () => {
    const { surfaceC } = readOcean(11.7, EVENT);
    expect(Math.max(...surfaceC) - Math.min(...surfaceC)).toBeLessThan(2.5);
  });

  it('moves the sea level by what the satellites saw', () => {
    const usual = readOcean(MOMENTS.peak, NORMAL).levelCm;
    const { levelCm } = readOcean(MOMENTS.peak, EVENT);
    const east = sampleAt(levelCm, 265) - sampleAt(usual, 265);
    const west = sampleAt(levelCm, 135) - sampleAt(usual, 135);
    expect(east).toBeGreaterThan(20);
    expect(east).toBeLessThan(32);
    expect(west).toBeLessThan(-10);
    expect(west).toBeGreaterThan(-20);
  });

  it('loses about a quarter of the warm water', () => {
    const before = meanOf(readOcean(8.5, EVENT).depthM);
    const after = meanOf(readOcean(MOMENTS.laNina, EVENT).depthM);
    expect(1 - after / before).toBeGreaterThan(0.18);
    expect(1 - after / before).toBeLessThan(0.32);
  });

  it('cools the surface at 125 degrees west by eight degrees in a month', () => {
    const before = sampleAt(readOcean(MOMENTS.tradesReturn, EVENT).surfaceC, COOLED_E);
    const after = sampleAt(readOcean(MOMENTS.tradesReturn + 1, EVENT).surfaceC, COOLED_E);
    expect(before - after).toBeGreaterThan(7);
    expect(before - after).toBeLessThan(9);
  });

  it('moves the storms to the middle and the rain to the coast', () => {
    const start = readOcean(0.5, EVENT);
    const peak = readOcean(MOMENTS.peak, EVENT);
    expect(peak.storms.lonE).toBeGreaterThan(200);
    expect(start.storms.lonE).toBeLessThan(140);
    expect(peak.islandRain).toBeLessThan(0.4);
    expect(start.coastRain).toBe(0);
    expect(readOcean(14, EVENT).coastRain).toBe(1);
  });

  it('weakens the trades without stopping them and sinks the fish', () => {
    const start = readOcean(0.5, EVENT);
    const peak = readOcean(MOMENTS.peak, EVENT);
    expect(peak.tradeMs).toBeGreaterThan(1);
    expect(peak.tradeMs).toBeLessThan(start.tradeMs / 2);
    expect(peak.upwelling).toBeGreaterThan(0);
    expect(peak.fish.depthM).toBeGreaterThan(start.fish.depthM);
    expect(peak.fish.amount).toBeLessThan(0.3);
  });

  it('ends in a la nina with cold water about 30 m down', () => {
    const { eastDepthM, anomalyC } = readOcean(MOMENTS.laNina, EVENT);
    expect(eastDepthM).toBeGreaterThan(25);
    expect(eastDepthM).toBeLessThan(35);
    expect(anomalyC).toBeLessThan(-1);
  });
});

describe('the other years', () => {
  it('leaves a normal year normal', () => {
    fromMonth(0, CYCLE_MONTHS, 0.5).forEach((month) => {
      const { anomalyC, depthM, tiltM, levelTiltCm } = readOcean(month, NORMAL);
      expect(Math.abs(anomalyC)).toBeLessThan(0.02);
      expect([...depthM]).toEqual([...NORMAL_DEPTH_M]);
      expect(tiltM).toBeGreaterThan(100);
      expect(tiltM).toBeLessThan(130);
      expect(levelTiltCm).toBeCloseTo(49, 0);
    });
  });

  it('gives the normal year a gentle season', () => {
    const march = readOcean(2.5, NORMAL);
    const september = readOcean(8.5, NORMAL);
    expect(march.coastC - september.coastC).toBeCloseTo(5.8, 0);
    expect(meanOf(NORMAL_SURFACE_C)).toBeGreaterThan(26);
  });

  it('brings the boundary up to about 30 m in the la nina year', () => {
    const { eastDepthM, anomalyC, storms, tradeMs } = readOcean(MOMENTS.peak, LA_NINA);
    expect(eastDepthM).toBeGreaterThan(25);
    expect(eastDepthM).toBeLessThan(35);
    expect(anomalyC).toBeLessThan(-1);
    expect(storms.lonE).toBeLessThan(readOcean(MOMENTS.peak, NORMAL).storms.lonE);
    expect(tradeMs).toBeGreaterThan(6);
  });

  it('sends one wave across and leaves everything else alone', () => {
    const deepest = fromMonth(ONE_WAVE_SPAN.start, ONE_WAVE_SPAN.end).map(
      (month) => readOcean(month, ONE_WAVE).deepeningM,
    );
    expect(Math.max(...deepest)).toBeGreaterThanOrEqual(20);
    expect(Math.max(...deepest)).toBeLessThanOrEqual(30);
    expect([...readOcean(ONE_WAVE_SPAN.end, ONE_WAVE).depthM]).toEqual([...NORMAL_DEPTH_M]);
  });
});

describe('the wind experiment', () => {
  const settled = (wind: number) => readOcean(0.5, { ...EVENT, wind });

  it('tilts the drawn boundary by what the slider says', () => {
    [0, 2, 4, 6].forEach((wind) => {
      const { tiltM, depthM, tradeMs } = settled(wind);
      expect(tradeMs).toBe(wind);
      expect(Math.abs(tiltM - tiltForWind(wind))).toBeLessThan(1);
      expect(depthM[0] - depthM[LAST]).toBeCloseTo(tiltM);
    });
  });

  it('lies flat and warm without wind and shallow and cool in a strong one', () => {
    expect(settled(TRADE_RANGE.min).levelTiltCm).toBeCloseTo(0);
    expect(settled(TRADE_RANGE.min).anomalyC).toBeGreaterThan(1);
    expect(settled(TRADE_RANGE.max).anomalyC).toBeLessThan(0);
    expect(settled(TRADE_RANGE.max).eastDepthM).toBeLessThan(45);
  });

  it('slopes the sea level against the boundary', () => {
    const { depthM, levelCm } = settled(6);
    expect(levelCm[0]).toBeGreaterThan(levelCm[LAST]);
    expect(depthM[0]).toBeGreaterThan(depthM[LAST]);
    expect(SAMPLE_LONS).toHaveLength(levelCm.length);
  });
});
