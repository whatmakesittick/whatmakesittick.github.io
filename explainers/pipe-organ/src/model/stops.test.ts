import { describe, expect, it } from 'vitest';
import { STOP_IDS } from '../ids';
import { NOTE_RANGE, noteHz } from './scale';
import { REGISTRATIONS, mixtureRatios, pipesOfKey, registrationOf, toggledStops } from './stops';

const TOP_PIPE_HZ = noteHz(NOTE_RANGE.max) * 4;
const KEYS = Array.from(
  { length: NOTE_RANGE.max - NOTE_RANGE.min + 1 },
  (_, index) => NOTE_RANGE.min + index,
);

describe('stops', () => {
  it('puts eight pipes over every key', () => {
    KEYS.forEach((note) => expect(pipesOfKey(note)).toHaveLength(8));
    expect(new Set(pipesOfKey(48).map((pipe) => pipe.id)).size).toBe(8);
  });

  it('sounds 4 and 2 foot stops one and two octaves up', () => {
    const hzOf = (stop: string) => pipesOfKey(36).find((pipe) => pipe.stop === stop)?.hz ?? 0;
    expect(hzOf('principal8')).toBeCloseTo(65.41, 2);
    expect(hzOf('octave4')).toBeCloseTo(130.81, 2);
    expect(hzOf('fifteenth2')).toBeCloseTo(261.63, 2);
  });

  it('breaks the mixture back going up the keyboard', () => {
    expect(mixtureRatios(36)).toEqual([6, 8, 12]);
    expect(mixtureRatios(48)).toEqual([4, 6, 8]);
    expect(mixtureRatios(60)).toEqual([3, 4, 6]);
    expect(mixtureRatios(96)).toEqual([2, 3, 4]);
  });

  it('never needs a pipe higher than the top of the 2 foot rank', () => {
    KEYS.flatMap(pipesOfKey).forEach((pipe) =>
      expect(pipe.hz).toBeLessThanOrEqual(TOP_PIPE_HZ + 0.001),
    );
  });

  it('recognises a registration and toggles stops in order', () => {
    expect(registrationOf(['trumpet8'])).toBe('trumpet8');
    expect(registrationOf(STOP_IDS)).toBe('full');
    expect(registrationOf(['octave4'])).toBeNull();
    expect(REGISTRATIONS.full).toEqual(STOP_IDS);
    expect(toggledStops(['gedackt8'], 'principal8')).toEqual(['principal8', 'gedackt8']);
    expect(toggledStops(['gedackt8'], 'gedackt8')).toEqual([]);
  });
});
