import { describe, expect, it } from 'vitest';
import { STOP_IDS } from '../ids';
import { MOMENTS } from './note';
import type { SpeechInputs } from './speech';
import { soundingPipes, voiceSpecs } from './voices';

const HELD: SpeechInputs = {
  phase: MOMENTS.held,
  note: 48,
  stops: ['principal8'],
  blower: true,
};

describe('voices', () => {
  it('names a voice after its key and pipe', () => {
    expect(voiceSpecs(HELD)).toEqual([
      expect.objectContaining({ id: '48:principal8:0', family: 'principal', gain: 1 }),
    ]);
  });

  it('sounds from the jet until the pallet shuts', () => {
    expect(soundingPipes({ ...HELD, phase: MOMENTS.jet - 1 })).toHaveLength(0);
    expect(soundingPipes({ ...HELD, phase: MOMENTS.jet })).toHaveLength(1);
    expect(soundingPipes({ ...HELD, phase: MOMENTS.palletShut - 1 })).toHaveLength(1);
    expect(soundingPipes({ ...HELD, phase: MOMENTS.palletShut })).toHaveLength(0);
  });

  it('gives no voice to a pushed-in stop, a dead blower or no stop', () => {
    expect(voiceSpecs({ ...HELD, stops: ['gedackt8'] }).map((voice) => voice.family)).toEqual([
      'flute',
    ]);
    expect(voiceSpecs({ ...HELD, blower: false })).toHaveLength(0);
    expect(voiceSpecs({ ...HELD, stops: [] })).toHaveLength(0);
  });

  it('gives eight voices on the full registration', () => {
    expect(voiceSpecs({ ...HELD, stops: STOP_IDS })).toHaveLength(8);
  });

  it('builds a low key more slowly than a high one', () => {
    const attack = (note: number) => voiceSpecs({ ...HELD, note })[0].attackSeconds;
    expect(attack(36)).toBeGreaterThan(attack(60));
  });
});
