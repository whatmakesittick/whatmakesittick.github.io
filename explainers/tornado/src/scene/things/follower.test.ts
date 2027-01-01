import { describe, expect, it } from 'vitest';
import { Follower } from './follower';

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
