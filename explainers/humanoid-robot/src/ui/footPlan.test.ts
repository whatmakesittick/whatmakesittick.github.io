import { describe, expect, it } from 'vitest';
import { STANCE_HALF_WIDTH, robotAt } from '../model';
import { SOLE_PATH, TOE_PATH, footPlan, markPoint, planPoint, planViewBox } from './footPlan';

const UNITS_PER_M = 200;
const STANDING_S = 20;
const RIGHT_STRIKE_S = 0;
const CHOICES = { fit: 'clean', gait: 'gen2', grip: 'right', kneeBend: null } as const;
const NUMBER = /-?\d+(?:\.\d+)?/g;

function viewBox(): number[] {
  return planViewBox().split(' ').map(Number);
}

function pathYs(path: string): number[] {
  const numbers = (path.match(NUMBER) ?? []).map(Number);
  return numbers.filter((_, index) => index % 2 === 1);
}

describe('foot plan', () => {
  it('puts the walking direction up the page and the right foot to the right', () => {
    expect(planPoint([-0.1, 0.2], [0, 0])).toEqual([20, -40]);
    expect(planPoint([0.3, 0.5], [0.3, 0.4])).toEqual([0, -20]);
  });

  it('draws a tall view centred on the feet', () => {
    const [left, top, width, height] = viewBox();
    expect(height).toBeGreaterThan(width);
    expect(left).toBe(-width / 2);
    expect(top).toBe(-height / 2);
  });

  it('draws the toe section ahead of the sole with a gap at the hinge', () => {
    const soleTop = Math.min(...pathYs(SOLE_PATH));
    const toeBottom = Math.max(...pathYs(TOE_PATH));
    expect(toeBottom).toBeLessThan(soleTop);
    expect(Math.max(...pathYs(SOLE_PATH))).toBeGreaterThan(0);
  });

  it('stands the feet side by side, the right one on the right', () => {
    const { feet } = footPlan(robotAt(STANDING_S, CHOICES).skeleton);
    const [right, left] = feet;
    expect(right).toMatchObject({ side: 'right', cy: 0 });
    expect(left).toMatchObject({ side: 'left', cy: 0 });
    expect(right.cx).toBeCloseTo(STANCE_HALF_WIDTH * UNITS_PER_M, 0);
    expect(left.cx).toBeCloseTo(-STANCE_HALF_WIDTH * UNITS_PER_M, 0);
    expect(Math.abs(right.angle)).toBeLessThan(1);
  });

  it('puts the striking foot ahead and keeps both inside the view', () => {
    const { feet } = footPlan(robotAt(RIGHT_STRIKE_S, CHOICES).skeleton);
    const [right, left] = feet;
    const [, top, , height] = viewBox();
    expect(right.cy).toBeLessThan(left.cy);
    feet.forEach(({ cy }) => {
      expect(cy).toBeGreaterThan(top);
      expect(cy).toBeLessThan(top + height);
    });
  });

  it('keeps the marks inside the view', () => {
    const [left, top, width, height] = viewBox();
    const [x, y] = markPoint([-5, 0, 5], [0, 0]);
    expect(x).toBeLessThan(left + width);
    expect(y).toBeGreaterThan(top);
    expect(markPoint([0, 1, 0.05], [0, 0])).toEqual([0, -10]);
    expect(Math.abs(markPoint([0, 0, -9], [0, 0])[1])).toBeLessThan(height / 2);
  });
});
