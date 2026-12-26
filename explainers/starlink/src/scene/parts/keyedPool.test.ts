import { describe, expect, it } from 'vitest';
import { KeyedPool } from './keyedPool';

describe('keyed pool', () => {
  it('keeps what stays, fades what goes and reuses it later', () => {
    const pool = new KeyedPool(3, (index) => index);
    pool.want(['a', 'b'], true);
    const kept = pool.of('b')?.item;
    pool.want(['b', 'c'], false);
    pool.advance(0.1);
    expect(pool.of('b')?.item).toBe(kept);
    expect(pool.of('b')?.level.value).toBe(1);
    expect(pool.of('a')?.level.value).toBeLessThan(1);
    expect(pool.of('c')?.level.value).toBeGreaterThan(0);
    while (pool.advance(0.1));
    pool.want(['b', 'd'], false);
    expect(pool.of('a')).toBeUndefined();
    expect(pool.of('d')).toBeDefined();
  });
});
