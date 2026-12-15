import { describe, expect, it } from 'vitest';
import { integrateDescent, sideStepAngle, swayAt } from './descent';

const SPEED = 20;
const START = -10;

describe('descent', () => {
  it('integrates a straight fall back from the catch', () => {
    const descent = integrateDescent({ start: START, speedAt: () => SPEED, angleAt: () => 0 });
    expect(descent.heightAt(START)).toBeCloseTo(SPEED * -START, 6);
    expect(descent.heightAt(0)).toBe(0);
    expect(descent.offsetAt(START)).toBeCloseTo(0, 9);
  });

  it('splits a slanted path into height and offset', () => {
    const angle = Math.PI / 6;
    const descent = integrateDescent({ start: START, speedAt: () => SPEED, angleAt: () => angle });
    expect(descent.heightAt(START)).toBeCloseTo(SPEED * -START * Math.cos(angle), 6);
    expect(descent.offsetAt(START)).toBeCloseTo(SPEED * -START * Math.sin(angle), 6);
  });

  it('eases the side-step in and out', () => {
    const step = { max: 1, start: -4, end: -2 };
    expect(sideStepAngle(-4, step)).toBe(0);
    expect(sideStepAngle(-3, step)).toBeCloseTo(1, 9);
    expect(sideStepAngle(-2, step)).toBe(0);
  });

  it('starts the sway from rest and lets it die away', () => {
    expect(swayAt(0, 10)).toBe(0);
    expect(Math.abs(swayAt(40.5, 10))).toBeLessThan(Math.abs(swayAt(2.5, 10)));
  });
});
