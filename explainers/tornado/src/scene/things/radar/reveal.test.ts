import { describe, expect, it } from 'vitest';
import { Reveal } from './reveal';

const TOP_M = 3000;
const LOW_M = 400;
const HIGH_M = 20_000;
const FRAME_S = 0.05;

function passed(reveal: Reveal, seconds: number): boolean {
  let isMoving = false;
  for (let at = 0; at < seconds; at += FRAME_S) isMoving = reveal.update(FRAME_S);
  return isMoving;
}

describe('Reveal', () => {
  it('waits until the camera is high above the blocks', () => {
    const reveal = new Reveal(false);
    reveal.aim(true);
    reveal.lookFrom(LOW_M, TOP_M);
    expect(passed(reveal, 1)).toBe(true);
    expect(reveal.share).toBe(0);
    reveal.lookFrom(HIGH_M, TOP_M);
    expect(passed(reveal, 1)).toBe(false);
    expect(reveal.share).toBe(1);
  });

  it('stays when the reader comes down afterwards', () => {
    const reveal = new Reveal(false);
    reveal.aim(true);
    reveal.lookFrom(HIGH_M, TOP_M);
    passed(reveal, 1);
    reveal.lookFrom(LOW_M, TOP_M);
    reveal.aim(true);
    passed(reveal, 1);
    expect(reveal.share).toBe(1);
  });

  it('never waits for ever', () => {
    const reveal = new Reveal(false);
    reveal.aim(true);
    passed(reveal, 4);
    expect(reveal.share).toBe(1);
  });

  it('goes out softly and waits again the next time', () => {
    const reveal = new Reveal(false);
    reveal.aim(true);
    reveal.lookFrom(HIGH_M, TOP_M);
    passed(reveal, 1);
    reveal.aim(false);
    reveal.update(FRAME_S);
    expect(reveal.share).toBeGreaterThan(0);
    expect(reveal.share).toBeLessThan(1);
    expect(passed(reveal, 1)).toBe(false);
    expect(reveal.share).toBe(0);
    reveal.aim(true);
    reveal.update(FRAME_S);
    expect(reveal.share).toBe(0);
  });

  it('is there at once for readers who want less motion', () => {
    const reveal = new Reveal(true);
    reveal.aim(true);
    expect(reveal.share).toBe(1);
    expect(reveal.update(FRAME_S)).toBe(false);
    reveal.aim(false);
    expect(reveal.share).toBe(0);
  });
});
