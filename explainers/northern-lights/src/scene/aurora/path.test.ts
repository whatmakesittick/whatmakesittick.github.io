import { describe, expect, it } from 'vitest';
import { ARC_COUNT, CYCLE, arcsAt, burstAt } from '../../model';
import { FORMS } from './forms';
import { alongAt, emptyPath, glowAt, layPath, reachOf, shareAt } from './path';

const POINTS = 300;
const STEP = 0.1;
const FARTHEST_KM = 9;
const FOLD_KM = 25;
const STRAY_KM = 60;
const NEAR = { from: 0.25, to: 0.75 } as const;

function pathAt(arc: number, unit: number) {
  const burst = burstAt(unit, true);
  const path = emptyPath(POINTS);
  layPath(FORMS[arc], arcsAt(burst)[arc], burst, unit, path);
  return path;
}

describe('the path of an arc', () => {
  it('has a form for every arc', () => {
    expect(FORMS).toHaveLength(ARC_COUNT);
  });

  it('passes the place of the flare at every time', () => {
    for (let unit = 0; unit <= CYCLE; unit += 7) {
      const { east, north } = pathAt(0, unit);
      const nearest = Math.min(...east.map((x, index) => Math.hypot(x, north[index])));
      expect(nearest, `at ${unit}`).toBeLessThan(4);
    }
  });

  it('is the same for the same moment', () => {
    expect(pathAt(2, 61.3)).toEqual(pathAt(2, 61.3));
  });

  it('travels, but never boils', () => {
    FORMS.forEach((_, arc) => {
      for (let unit = 40; unit < 90; unit += 6.5) {
        const [before, after] = [pathAt(arc, unit), pathAt(arc, unit + STEP)];
        for (let index = NEAR.from * POINTS; index < NEAR.to * POINTS; index += 1) {
          const moved = Math.hypot(
            after.east[index] - before.east[index],
            after.north[index] - before.north[index],
          );
          expect(moved, `arc ${arc} at ${unit}`).toBeLessThan(FARTHEST_KM);
        }
      }
    });
  });

  it('winds more in the breakup than in the quiet arc', () => {
    const lengthOf = (unit: number) => {
      const { east, north } = pathAt(0, unit);
      let length = 0;
      for (let index = 1; index < POINTS; index += 1) {
        length += Math.hypot(east[index] - east[index - 1], north[index] - north[index - 1]);
      }
      return length / (east[POINTS - 1] - east[0]);
    };
    expect(lengthOf(5)).toBeLessThan(1.05);
    expect(lengthOf(56)).toBeGreaterThan(1.2);
  });

  it('folds over itself once in the breakup, west of the flare', () => {
    const turnsBack = (unit: number) => {
      const { along, east } = pathAt(0, unit);
      const farthest = Array.from(east, (_, index) => Math.max(...east.slice(0, index + 1)));
      const back = Array.from(east, (x, index) => farthest[index] - x > FOLD_KM);
      return back.flatMap((now, index) => (now && !back[index - 1] ? [along[index]] : []));
    };
    expect(turnsBack(20)).toHaveLength(0);
    const folds = turnsBack(54);
    expect(folds).toHaveLength(1);
    expect(folds[0]).toBeLessThan(0);
  });

  it('keeps to the reach towards the pole that the model gives', () => {
    for (let unit = 44; unit <= CYCLE; unit += 2) {
      const { polewardKm } = burstAt(unit, true);
      FORMS.forEach((_, arc) => {
        const farthest = Math.max(...pathAt(arc, unit).north);
        expect(farthest, `arc ${arc} at ${unit}`).toBeLessThan(polewardKm + STRAY_KM);
      });
    }
  });

  it('turns shares into places along the arc and back', () => {
    const burst = burstAt(56, true);
    const reach = reachOf(FORMS[0], arcsAt(burst)[0], burst);
    [0, 0.3, 0.8, 1].forEach((share) =>
      expect(shareAt(reach, alongAt(reach, share))).toBeCloseTo(share),
    );
  });

  it('fades out softly at both ends', () => {
    const [arc] = arcsAt(burstAt(52, true));
    const { extraKm } = FORMS[0].sweep;
    const light = (along: number) => glowAt(FORMS[0], arc, along, 52);
    expect(light(-arc.westKm - extraKm - 330)).toBeCloseTo(0);
    expect(light(arc.eastKm + 330)).toBeCloseTo(0);
    expect(light(FORMS[0].glow.at)).toBeGreaterThan(0.9);
  });
});
