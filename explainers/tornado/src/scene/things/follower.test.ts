import { describe, expect, it } from 'vitest';
import { Follower, Passage } from './follower';

describe('a follower', () => {
  it('runs after its goal without passing it, then rests on it', () => {
    const follower = new Follower(100, 0.2);
    follower.aim(200);
    let last = 100;
    let frames = 0;
    while (follower.update(1 / 60)) {
      expect(follower.value).toBeGreaterThan(last);
      expect(follower.value).toBeLessThanOrEqual(200);
      last = follower.value;
      frames += 1;
    }
    expect(follower.value).toBe(200);
    expect(frames).toBeLessThan(120);
  });

  it('jumps when it may not move', () => {
    const follower = new Follower(1, 0);
    follower.aim(5);
    expect(follower.update(0)).toBe(true);
    expect(follower.value).toBe(5);
    expect(follower.update(0)).toBe(false);
  });
});

describe('a passage', () => {
  it('takes its time there and back, and none when it jumps', () => {
    const passage = new Passage(0.5);
    passage.go(true, false);
    expect(passage.update(0.25)).toBe(true);
    expect(passage.share).toBeCloseTo(0.5);
    passage.go(false, false);
    while (passage.update(0.1)) expect(passage.share).toBeLessThan(0.5);
    expect(passage.share).toBe(0);
    passage.go(true, true);
    expect(passage.share).toBe(1);
    expect(passage.update(0.1)).toBe(false);
  });
});
