import { describe, expect, it } from 'vitest';
import { STOP_IDS } from '../ids';
import { MOMENTS } from './note';
import { noteHz } from './scale';
import { BREATH_NOISE, attackSeconds, pipeLevel, pipeNoise, speechAt } from './speech';
import type { SpeechInputs } from './speech';

const HELD: SpeechInputs = {
  phase: MOMENTS.held,
  note: 48,
  stops: ['principal8'],
  blower: true,
};

const sounding = (inputs: SpeechInputs) => speechAt(inputs).pipes.filter((pipe) => pipe.level > 0);

describe('speech', () => {
  it('builds low pipes more slowly than high ones', () => {
    const attack = (note: number) => attackSeconds({ family: 'principal', hz: noteHz(note) });
    expect(attack(36)).toBeCloseTo(0.76, 2);
    expect(attack(60)).toBeCloseTo(0.19, 2);
    expect(attack(84)).toBeCloseTo(0.048, 3);
    expect(pipeLevel(360, attack(60))).toBeGreaterThan(pipeLevel(360, attack(36)));
  });

  it('starts noisy and settles to a soft breath', () => {
    expect(pipeNoise(MOMENTS.jet, 0.4)).toBe(1);
    expect(pipeNoise(MOMENTS.held, 0.4)).toBe(BREATH_NOISE);
    expect(pipeLevel(MOMENTS.held, 0.4)).toBe(1);
    expect(pipeLevel(MOMENTS.silent, 0.4)).toBe(0);
    expect(pipeNoise(0, 0.4)).toBe(0);
  });

  it('feeds only the pipes of drawn stops', () => {
    expect(sounding(HELD).map((pipe) => pipe.stop)).toEqual(['principal8']);
    expect(sounding({ ...HELD, stops: STOP_IDS })).toHaveLength(8);
    expect(sounding({ ...HELD, stops: [] })).toHaveLength(0);
  });

  it('goes silent and lets the reservoir down without the blower', () => {
    const reading = speechAt({ ...HELD, blower: false });
    expect(reading.pipes.every((pipe) => pipe.fed === 0 && pipe.level === 0)).toBe(true);
    expect(reading.channelWind).toBe(0);
    expect(reading.reservoirLift).toBe(0);
    expect(reading.regulatorOpen).toBe(0);
    expect(reading.keyDip).toBe(1);
  });

  it('sags the reservoir a little while pipes draw wind', () => {
    expect(speechAt(HELD).reservoirLift).toBeCloseTo(0.85, 5);
    expect(speechAt({ ...HELD, phase: 0 }).reservoirLift).toBe(1);
    expect(speechAt({ ...HELD, stops: [] }).reservoirLift).toBe(1);
  });

  it('shows the mouth of the first drawn flue stop', () => {
    expect(speechAt(HELD).mouth?.stop).toBe('principal8');
    expect(speechAt({ ...HELD, stops: ['octave4', 'gedackt8'] }).mouth?.stop).toBe('gedackt8');
    expect(speechAt({ ...HELD, stops: ['trumpet8'] }).mouth).toBeNull();
  });
});
