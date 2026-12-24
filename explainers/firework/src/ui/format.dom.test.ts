import { beforeAll, describe, expect, it } from 'vitest';
import {
  formatClock,
  formatFuse,
  formatMetres,
  formatPace,
  formatShellSpeed,
  formatStarSize,
  formatStarSpeed,
} from './format';
import { initTestLocale } from './testing';

describe('firework numbers', () => {
  beforeAll(() => initTestLocale());

  it.each([
    [0, '0.0 m'],
    [0.67, '0.7 m'],
    [9.94, '9.9 m'],
    [9.97, '10 m'],
    [189.7, '190 m'],
    [-0.4, '0.0 m'],
  ])('writes %s metres as %s', (metres, text) => {
    expect(formatMetres(metres)).toBe(text);
  });

  it.each([
    [0, '0 km/h'],
    [1, '0 km/h'],
    [-1.3, '0 km/h'],
    [6, '20 km/h, going up'],
    [-30, '110 km/h, going down'],
    [54.7, '200 km/h, going up'],
    [88, '300 km/h, going up'],
  ])('writes a shell at %s m/s as %s', (speed, text) => {
    expect(formatShellSpeed(speed)).toBe(text);
  });

  it('writes the speed of the stars without a direction', () => {
    expect(formatStarSpeed(100)).toBe('350 km/h, each star');
    expect(formatStarSpeed(9.2)).toBe('30 km/h, each star');
  });

  it('writes the clock, the fuse, the pace and the star', () => {
    expect(formatClock(3, null)).toBe('still to come');
    expect(formatClock(9, 0.0131)).toBe('0.013 s');
    expect(formatFuse(5.5)).toBe('5.5 s');
    expect(formatPace(null)).toBe('still to come');
    expect(formatPace(3.28)).toBe('3.3 ms of real time');
    expect(formatPace(782)).toBe('782 ms of real time');
    expect(formatPace(1564)).toBe('1.6 s of real time');
    expect(formatStarSize(15.5)).toBe('15.5 mm across');
  });
});
