import { describe, expect, it } from 'vitest';
import { timeText } from './clockText';

describe('the time of day', () => {
  it('counts from half past three in the afternoon, local time', () => {
    expect([0, 41, 82, 110].map(timeText)).toEqual(['15:30', '16:11', '16:52', '17:20']);
  });

  it('changes the minute on the minute, whatever the rounding of the curve', () => {
    expect([timeText(41 - 1e-6), timeText(41 + 1e-6)]).toEqual(['16:11', '16:11']);
    expect(timeText(40.5)).toBe('16:10');
  });
});
