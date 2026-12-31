import { describe, expect, it } from 'vitest';
import { CLIP, cardFrame, dissolveFrames, parseCard } from './cardClip.ts';

const HALF_WAY = CLIP.frames / 2;
const QUARTER = CLIP.frames / 4;

describe('parseCard', () => {
  it('fills in a camera that stands still', () => {
    expect(parseCard({ preset: 'overview', phase: [0, 10] })).toMatchObject({
      zoom: 1,
      orbit: 0,
      sway: 0,
      view: {},
    });
  });

  it('rejects a field it does not know', () => {
    expect(() => parseCard({ preset: 'overview', phase: [0, 10], swing: 3 })).toThrow();
  });
});

describe('cardFrame', () => {
  it('runs the timeline from the first phase to the last', () => {
    const card = parseCard({ preset: 'overview', phase: [2, 10] });
    expect(cardFrame(card, 0).phase).toBe(2);
    expect(cardFrame(card, HALF_WAY).phase).toBe(6);
  });

  it('waits at the first phase while the scene warms up', () => {
    const card = parseCard({ preset: 'overview', phase: [2, 10] });
    expect(cardFrame(card, -CLIP.warmUpFrames).phase).toBe(2);
  });

  it('wraps a timeline that repeats, before and after its ends', () => {
    const card = parseCard({ preset: 'overview', phase: [300, 660], cycle: 360 });
    expect(cardFrame(card, HALF_WAY).phase).toBe(120);
    expect(cardFrame(card, CLIP.frames).phase).toBe(300);
    const early = parseCard({ preset: 'overview', phase: [0, 360], cycle: 360 });
    expect(cardFrame(early, -QUARTER).phase).toBe(270);
  });

  it('sways around its own angle and ends where it began', () => {
    const card = parseCard({ preset: 'overview', phase: [0, 1], orbit: 20, sway: 8 });
    expect(cardFrame(card, 0).orbit).toBe(20);
    expect(cardFrame(card, QUARTER).orbit).toBeCloseTo(28);
    expect(cardFrame(card, CLIP.frames).orbit).toBeCloseTo(20);
  });
});

describe('dissolveFrames', () => {
  it('dissolves only a timeline that does not repeat', () => {
    expect(dissolveFrames(parseCard({ preset: 'a', phase: [0, 1] }))).toBe(CLIP.dissolveFrames);
    expect(dissolveFrames(parseCard({ preset: 'a', phase: [0, 1], cycle: 1 }))).toBe(0);
  });
});
