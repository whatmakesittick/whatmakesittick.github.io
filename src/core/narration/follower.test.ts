import { describe, expect, it } from 'vitest';
import { scrollNeeded } from './follower';

const VIEWPORT = 1000;

describe('scrollNeeded', () => {
  it('leaves the page alone while the sentence is in the middle band', () => {
    expect(scrollNeeded({ top: 300, bottom: 360 }, 0, VIEWPORT)).toBe(0);
    expect(scrollNeeded({ top: 620, bottom: 680 }, 0, VIEWPORT)).toBe(0);
  });

  it('brings a sentence near the bottom up to the resting line', () => {
    expect(scrollNeeded({ top: 650, bottom: 710 }, 0, VIEWPORT)).toBe(350);
  });

  it('brings a sentence above the band down to the resting line', () => {
    expect(scrollNeeded({ top: 40, bottom: 100 }, 0, VIEWPORT)).toBe(-260);
  });

  it('counts only the room below a stage that covers the top', () => {
    expect(scrollNeeded({ top: 520, bottom: 560 }, 400, VIEWPORT)).toBe(0);
    expect(scrollNeeded({ top: 900, bottom: 940 }, 400, VIEWPORT)).toBe(320);
  });
});
