import { describe, expect, it } from 'vitest';
import { PHASE_IDS } from '../ids';
import {
  CYCLE_UNITS,
  MOMENTS,
  PHASE_RANGES,
  SPEAK_SECONDS,
  channelWind,
  fingerGrams,
  footWind,
  keyDip,
  keyHeld,
  phaseAt,
  speakSeconds,
} from './note';

describe('note', () => {
  it('covers the cycle with phases that touch', () => {
    const edges = PHASE_IDS.map((id) => PHASE_RANGES[id]);
    expect(edges[0].start).toBe(0);
    expect(edges[edges.length - 1].end).toBe(CYCLE_UNITS);
    edges.slice(1).forEach((range, index) => expect(range.start).toBe(edges[index].end));
    expect(phaseAt(MOMENTS.jet)).toBe('speak');
    expect(phaseAt(MOMENTS.held)).toBe('hold');
    expect(phaseAt(CYCLE_UNITS)).toBe('release');
  });

  it('maps the speaking phase to real time', () => {
    expect(speakSeconds(MOMENTS.jet - 1)).toBe(0);
    expect(speakSeconds(460)).toBeCloseTo(SPEAK_SECONDS / 2, 5);
    expect(speakSeconds(MOMENTS.held)).toBe(SPEAK_SECONDS);
  });

  it('presses the key, holds it and lets it up', () => {
    expect(keyDip(0)).toBe(0);
    expect(keyDip(MOMENTS.pluck)).toBeCloseTo(0.25, 5);
    expect(keyDip(MOMENTS.held)).toBe(1);
    expect(keyDip(MOMENTS.palletShut)).toBe(0);
    expect(keyHeld(MOMENTS.held)).toBe(true);
    expect(keyHeld(MOMENTS.keyUp)).toBe(false);
  });

  it('fills the channel before the pipe feet and drains both', () => {
    expect(channelWind(MOMENTS.pluck)).toBe(0);
    expect(channelWind(200)).toBeGreaterThan(footWind(200));
    expect(footWind(MOMENTS.jet)).toBe(1);
    expect(channelWind(MOMENTS.silent)).toBe(0);
    expect(footWind(MOMENTS.silent)).toBe(0);
  });

  it('peaks at the pluck and then eases', () => {
    expect(fingerGrams(0)).toBe(0);
    expect(fingerGrams(MOMENTS.pluck)).toBeCloseTo(200, 5);
    expect(fingerGrams(MOMENTS.held)).toBe(75);
    expect(fingerGrams(MOMENTS.keyUp)).toBe(75);
    expect(fingerGrams(MOMENTS.palletShut)).toBe(0);
  });
});
