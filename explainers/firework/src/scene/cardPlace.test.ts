import { describe, expect, it } from 'vitest';
import { dropBelow } from './cardPlace';

const CARD = { left: 16, right: 168, top: 16, bottom: 190 };
const CHIP = { left: 12, right: 142, top: 12, bottom: 48 };

describe('the card and what a host keeps on its stage', () => {
  it('goes below a chip in its own corner', () => {
    expect(CARD.top + dropBelow(CARD, [CHIP])).toBe(CHIP.bottom + 8);
  });

  it('goes below the lowest of several', () => {
    const line = { left: 0, right: 640, top: 0, bottom: 64 };
    expect(CARD.top + dropBelow(CARD, [line, CHIP])).toBe(line.bottom + 8);
  });

  it('stays where it is beside a panel in another corner', () => {
    const gauge = { left: 600, right: 784, top: 16, bottom: 220 };
    const dock = { left: 16, right: 784, top: 96, bottom: 280 };
    expect(dropBelow(CARD, [])).toBe(0);
    expect(dropBelow(CARD, [gauge, dock])).toBe(0);
  });
});
