import { describe, expect, it } from 'vitest';
import { idealLength, noteHz, noteName, pipeSize, principalDiameter } from './scale';

describe('scale', () => {
  it('tunes equal temperament from A4 at 440 Hz', () => {
    expect(noteHz(69)).toBe(440);
    expect(noteHz(36)).toBeCloseTo(65.41, 2);
    expect(noteHz(60)).toBeCloseTo(261.63, 2);
    expect(noteHz(96)).toBeCloseTo(2093, 0);
  });

  it('names a key by pitch and octave', () => {
    expect(noteName(36)).toEqual({ name: 'c', octave: 2 });
    expect(noteName(49)).toEqual({ name: 'cSharp', octave: 3 });
    expect(noteName(96)).toEqual({ name: 'c', octave: 7 });
  });

  it('halves the diameter every 17th note', () => {
    expect(principalDiameter(noteHz(36))).toBeCloseTo(0.15, 5);
    expect(principalDiameter(noteHz(52))).toBeCloseTo(0.075, 5);
  });

  it('gives the textbook lengths at 343 m/s', () => {
    expect(idealLength(noteHz(36), 'open')).toBeCloseTo(2.62, 2);
    expect(idealLength(noteHz(36), 'stopped')).toBeCloseTo(1.31, 2);
  });

  it('makes real pipes a little shorter than the formula', () => {
    const lowC = noteHz(36);
    expect(pipeSize('principal', lowC).lengthM).toBeCloseTo(2.49, 2);
    expect(pipeSize('flute', lowC).lengthM).toBeCloseTo(1.21, 2);
    expect(pipeSize('reed', lowC).lengthM).toBeCloseTo(pipeSize('principal', lowC).lengthM, 5);
    expect(pipeSize('principal', lowC).footM).toBeCloseTo(0.45, 5);
  });

  it('keeps the top pipe of the 2 foot rank near 2 cm', () => {
    const top = pipeSize('principal', noteHz(96) * 4);
    expect(top.lengthM).toBeGreaterThan(0.015);
    expect(top.lengthM).toBeLessThan(0.021);
  });
});
