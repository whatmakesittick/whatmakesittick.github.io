import { describe, expect, it } from 'vitest';
import { PLACE_IDS } from '../ids';
import { circumstancesOf } from './local';
import { clockHoursOf } from './places';

describe('clockHoursOf', () => {
  it('puts the dark over Tarifa at 10:47 and over Luxor at 13:05', () => {
    const clock = (place: 'tarifa' | 'luxor') => {
      const seconds =
        circumstancesOf('aug2', place).max + (clockHoursOf(place, 'aug2') ?? 0) * 3600;
      return [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60)];
    };
    expect(clock('tarifa')).toEqual([10, 47]);
    expect(clock('luxor')).toEqual([13, 5]);
  });

  it('knows no clock at sea or in winter', () => {
    expect(clockHoursOf('atlantic', 'aug2')).toBeNull();
    PLACE_IDS.forEach((place) => expect(clockHoursOf(place, 'feb6')).toBeNull());
  });
});
