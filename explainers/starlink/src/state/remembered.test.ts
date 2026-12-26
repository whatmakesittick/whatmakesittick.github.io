import { describe, expect, it, vi } from 'vitest';
import { remembered } from './remembered';

describe('remembered', () => {
  it('reads again only when an input changes', () => {
    const read = vi.fn((a: number, b: string) => ({ text: `${a} ${b}` }));
    const cached = remembered(read);
    const first = cached(1, 'a');
    expect(cached(1, 'a')).toBe(first);
    expect(cached(2, 'a').text).toBe('2 a');
    expect(cached(2, 'b').text).toBe('2 b');
    expect(cached(1, 'a')).not.toBe(first);
    expect(read).toHaveBeenCalledTimes(4);
  });
});
