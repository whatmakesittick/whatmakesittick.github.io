import { describe, expect, it } from 'vitest';
import { DoubleBuffer } from './doubleBuffer';

interface Counter {
  count: number;
}

function counters() {
  return new DoubleBuffer(
    (): Counter => ({ count: 0 }),
    (free, count: number) => Object.assign(free, { count }),
  );
}

describe('double buffer', () => {
  it('starts with a created state', () => {
    expect(counters().current).toEqual({ count: 0 });
  });

  it('writes into the free state and leaves the one handed over before untouched', () => {
    const buffer = counters();
    const first = buffer.handOver(1);
    const second = buffer.handOver(2);
    expect(first).toEqual({ count: 1 });
    expect(second).toEqual({ count: 2 });
    expect(buffer.current).toBe(second);
  });

  it('takes turns between two states', () => {
    const buffer = counters();
    const first = buffer.handOver(1);
    buffer.handOver(2);
    expect(buffer.handOver(3)).toBe(first);
  });
});
