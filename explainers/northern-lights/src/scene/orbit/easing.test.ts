import { describe, expect, it } from 'vitest';
import { Glide, nearestTurn } from './easing';

describe('a glide', () => {
  it('starts quickly, arrives in time and rests', () => {
    const glide = new Glide(0, 0.5, false);
    glide.aim(9);
    expect(glide.value).toBe(0);
    expect(glide.advance(0.1)).toBe(true);
    expect(glide.value).toBeGreaterThan(3);
    glide.advance(0.4);
    expect(glide.value).toBe(9);
    expect(glide.advance(0.1)).toBe(false);
  });

  it('turns round on its way without a jump', () => {
    const glide = new Glide(0, 0.5, false);
    glide.aim(9);
    glide.advance(0.2);
    const here = glide.value;
    glide.aim(2);
    expect(glide.value).toBe(here);
  });

  it('jumps for stillness', () => {
    const glide = new Glide(0, 0.5, true);
    glide.aim(9);
    expect(glide.value).toBe(9);
    expect(glide.advance(0.1)).toBe(false);
  });
});

describe('the nearest turn', () => {
  it('takes the short way round the globe', () => {
    expect(nearestTurn(139.7, -94)).toBeCloseTo(-220.3);
    expect(nearestTurn(-69, 30)).toBe(-69);
  });
});
